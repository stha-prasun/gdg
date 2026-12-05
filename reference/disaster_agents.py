"""
Multi-agent disaster monitor for Nepal, India and China.

[1] search_disaster_news  (Groq LLM A + Tavily + USGS earthquake lookup)
[2] verify_event          (code checks + Groq LLM B judge + optional 2nd Tavily search)
[3] classify_urgency      (zero-shot DistilBERT-MNLI + deterministic overrides)

Key rule: an event only counts if the DISASTER ITSELF happened within the last
MAX_AGE_DAYS days. Fresh articles about older disasters (death-toll updates,
identification, reconstruction, anniversaries) are dropped.

Run:  pipenv run python disaster_agents.py
"""

from __future__ import annotations

import json
import math
import os
import re
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from typing import Literal, Optional
from urllib.parse import urlparse

import requests
from dotenv import load_dotenv
from langchain_core.tools import tool
from langchain_groq import ChatGroq
from langchain_tavily import TavilySearch
from pydantic import BaseModel, Field

load_dotenv()

# --------------------------------------------------------------------------
# Config
# --------------------------------------------------------------------------
COUNTRIES = ["Nepal", "India", "China"]

# Two different model families on purpose, to reduce correlated bias.
SEARCH_MODEL = os.getenv("GROQ_SEARCH_MODEL", "qwen/qwen3.8-27b")   # Alibaba
VERIFY_MODEL = os.getenv("GROQ_VERIFY_MODEL", "openai/gpt-oss-20b")  # OpenAI open-weights

NLI_MODEL = "typeform/distilbert-base-uncased-mnli"

# The disaster itself must have OCCURRED within this many days (today counts as day 0).
MAX_AGE_DAYS = int(os.getenv("MAX_AGE_DAYS", "3"))
MIN_DISTINCT_DOMAINS = 2
CONFIDENCE_THRESHOLD = 0.7
BORDERLINE_LOW = 0.5

TRUSTED_DOMAINS = {
    # global
    "reuters.com", "apnews.com", "bbc.com", "bbc.co.uk", "aljazeera.com", "reliefweb.int",
    "un.org", "ifrc.org", "wmo.int", "usgs.gov", "cnn.com", "theguardian.com", "dw.com",
    "france24.com", "channelnewsasia.com",
    # nepal
    "kathmandupost.com", "risingnepaldaily.com", "myrepublica.nagariknetwork.com",
    "onlinekhabar.com", "bipad.gov.np", "seismonepal.gov.np",
    # india
    "thehindu.com", "indianexpress.com", "hindustantimes.com", "ndtv.com",
    "timesofindia.indiatimes.com", "pib.gov.in", "ndma.gov.in", "mausam.imd.gov.in",
    # china
    "xinhuanet.com", "english.news.cn", "chinadaily.com.cn", "cgtn.com", "scmp.com",
    "globaltimes.cn",
}

# Social media and syndication sites: excluded from search and never counted as
# independent confirmation (they mostly repeat other outlets' stories).
SYNDICATION_DOMAINS = {
    "facebook.com", "x.com", "twitter.com", "reddit.com", "instagram.com", "youtube.com",
    "tiktok.com", "yahoo.com", "aol.com", "msn.com", "flipboard.com", "newsbreak.com",
}

# Rough bounding boxes (min_lat, max_lat, min_lon, max_lon) for USGS lookups
BBOX = {
    "Nepal": (26.3, 30.5, 80.0, 88.3),
    "India": (6.0, 36.0, 68.0, 98.0),
    "China": (18.0, 54.0, 73.0, 135.0),
}

# --------------------------------------------------------------------------
# Urgency levels (zero-shot candidate labels -> level)
# --------------------------------------------------------------------------
LEVELS = ["moderate", "high", "critical"]
LEVEL_RANK = {l: i for i, l in enumerate(LEVELS)}
LABEL_TO_LEVEL = {
    "minor with limited local impact": "moderate",
    "serious with significant damage and casualties": "high",
    "catastrophic with mass casualties and widespread destruction": "critical",
}


# --------------------------------------------------------------------------
# Schemas (no defaults, so they work with strict JSON-schema mode)
# --------------------------------------------------------------------------
class ExtractedEvent(BaseModel):
    title: str = Field(description="Short factual headline of the disaster event")
    is_natural_disaster: bool = Field(
        description="True ONLY for natural disasters. False for industrial accidents, building or "
                    "warehouse fires, explosions, traffic or air crashes, terrorism, conflict, or "
                    "any human-caused incident."
    )
    type: Literal[
        "earthquake", "flood", "cyclone", "storm", "landslide", "wildfire", "heatwave",
        "cold_wave", "drought", "avalanche", "glacial_lake_outburst", "tsunami",
        "volcanic_eruption", "lightning", "other_natural",
    ]
    country: Literal["Nepal", "India", "China"]
    location: str = Field(description="Most specific place mentioned (district/state/province)")
    event_date: Optional[str] = Field(
        description="YYYY-MM-DD on which the disaster itself OCCURRED (NOT the article date). "
                    "Resolve words like 'Wednesday' or 'yesterday' using today's date. "
                    "null if the sources do not make it clear."
    )
    report_type: Literal["new_event", "follow_up", "retrospective", "forecast_or_risk", "other"] = Field(
        description=(
            "new_event = the disaster itself just happened. "
            "follow_up = updated death toll, rescue, identification, recovery, funding, "
            "investigation or politics about an EARLIER disaster. "
            "retrospective = anniversary or look-back. "
            "forecast_or_risk = warnings, protests, preparedness, risk assessments."
        )
    )
    summary: str = Field(description="2-3 sentence factual summary incl. casualties/damage if stated")
    source_ids: list[int] = Field(description="Ids of the numbered sources that report this event")


class ExtractionResult(BaseModel):
    events: list[ExtractedEvent]


class JudgeResult(BaseModel):
    same_event: bool = Field(description="True if the sources describe the same real event as the claim")
    occurred_within_window: bool = Field(
        description="True only if the disaster ITSELF occurred within the allowed window, "
                    "not merely that articles about it were published recently"
    )
    confidence: float = Field(description="0.0-1.0 confidence the event is real and accurately described")
    conflicts: list[str] = Field(description="Contradictions between sources (empty list if none)")
    reasoning: str = Field(description="One or two sentences")


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------
def today_utc() -> datetime:
    return datetime.now(timezone.utc)


def get_llm(model: str) -> ChatGroq:
    return ChatGroq(model=model, temperature=0, max_retries=3)


def structured_invoke(model: str, schema: type[BaseModel], prompt: str):
    """Call a Groq model for structured output, trying several methods.
    Some models are unreliable with tool-calling, so fall back to other modes."""
    llm = get_llm(model)
    last_err: Exception | None = None
    for method in ("json_schema", "function_calling", "json_mode"):
        try:
            p = prompt
            if method == "json_mode":
                p += (
                    "\n\nRespond with a single JSON object only, matching this JSON schema:\n"
                    + json.dumps(schema.model_json_schema())
                )
            result = llm.with_structured_output(schema, method=method).invoke(p)
            if result is not None:
                return result
        except Exception as e:  # try the next method
            last_err = e
    raise RuntimeError(f"structured output failed for {model}: {last_err}")


def domain_of(url: str) -> str:
    host = urlparse(url).netloc.lower()
    return host[4:] if host.startswith("www.") else host


def is_trusted(domain: str) -> bool:
    return any(domain == t or domain.endswith("." + t) for t in TRUSTED_DOMAINS)


def is_syndication(domain: str) -> bool:
    return any(domain == s or domain.endswith("." + s) for s in SYNDICATION_DOMAINS)


def parse_date(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        dt = parsedate_to_datetime(value)
    except (TypeError, ValueError):
        try:
            dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def event_age_days(event: dict) -> Optional[int]:
    """Whole days between today and the day the disaster itself occurred."""
    d = parse_date(event.get("event_date"))
    if not d:
        return None
    return (today_utc().date() - d.date()).days


def event_is_recent(event: dict) -> bool:
    """True only for a NEW natural disaster whose own date falls inside the window."""
    if not event.get("is_natural_disaster"):
        return False
    if event.get("report_type") != "new_event":
        return False
    age = event_age_days(event)
    return age is not None and 0 <= age <= MAX_AGE_DAYS


def tavily_news(query: str, max_results: int = 8) -> list[dict]:
    search = TavilySearch(
        max_results=max_results,
        topic="news",
        time_range="day" if MAX_AGE_DAYS <= 1 else "week" if MAX_AGE_DAYS <= 7 else "month",
        exclude_domains=sorted(SYNDICATION_DOMAINS),
    )
    try:
        res = search.invoke({"query": query})
    except Exception as e:  # network / quota
        print(f"[tavily] failed for '{query}': {e}")
        return []
    return res.get("results", []) if isinstance(res, dict) else []


def to_source(r: dict) -> dict:
    url = r.get("url", "")
    return {
        "url": url,
        "domain": domain_of(url),
        "title": r.get("title", ""),
        "snippet": (r.get("content") or "")[:600],
        "published": r.get("published_date"),
    }


# --------------------------------------------------------------------------
# Authoritative feed: USGS earthquakes
# --------------------------------------------------------------------------
def usgs_quakes(country: str, days: int = MAX_AGE_DAYS + 2, min_mag: float = 4.5) -> list[dict]:
    lat0, lat1, lon0, lon1 = BBOX[country]
    start = (today_utc() - timedelta(days=days)).strftime("%Y-%m-%d")
    try:
        r = requests.get(
            "https://earthquake.usgs.gov/fdsnws/event/1/query",
            params={
                "format": "geojson", "starttime": start, "minmagnitude": min_mag,
                "minlatitude": lat0, "maxlatitude": lat1,
                "minlongitude": lon0, "maxlongitude": lon1, "orderby": "time",
            },
            timeout=20,
        )
        r.raise_for_status()
        features = r.json().get("features", [])
    except Exception as e:
        print(f"[usgs] failed: {e}")
        return []
    out = []
    for f in features:
        p = f["properties"]
        out.append({
            "mag": p.get("mag"),
            "place": p.get("place", ""),
            "time": datetime.fromtimestamp(p["time"] / 1000, tz=timezone.utc),
            "url": p.get("url", ""),
        })
    return out


def _tokens(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z]{4,}", text.lower())}


def authoritative_sources(event: dict, quakes: dict) -> list[dict]:
    """Return an extra USGS source if it corroborates a reported earthquake."""
    if event["type"] != "earthquake":
        return []
    text = f"{event['title']} {event['summary']}"
    ev_date = parse_date(event.get("event_date")) or today_utc()
    m = re.search(r"(?:magnitude|\bM)\s?(\d(?:\.\d)?)", text, re.I)
    reported = float(m.group(1)) if m else None
    loc_tokens = _tokens(event["location"])
    for q in quakes.get(event["country"], []):
        close_in_time = abs((q["time"] - ev_date).total_seconds()) <= 2 * 86400
        mag_match = reported is not None and q["mag"] and abs(q["mag"] - reported) <= 0.4
        place_match = bool(loc_tokens & _tokens(q["place"]))
        if close_in_time and (mag_match or place_match):
            return [{
                "url": q["url"], "domain": "earthquake.usgs.gov",
                "title": f"USGS: M{q['mag']} - {q['place']}",
                "snippet": f"USGS recorded M{q['mag']} at {q['place']} on {q['time'].isoformat()}",
                "published": q["time"].isoformat(),
            }]
    return []


# --------------------------------------------------------------------------
# TOOL 1: search_disaster_news
# --------------------------------------------------------------------------
@tool
def search_disaster_news(countries: list[str] | None = None) -> list[dict]:
    """Search the web for disasters that recently OCCURRED in Nepal, India and China and
    return candidate events with title, type, location, event_date and sources."""
    countries = countries or COUNTRIES
    quakes = {c: usgs_quakes(c) for c in countries if c in BBOX}
    candidates: list[dict] = []
    today = today_utc().strftime("%A %Y-%m-%d")

    for country in countries:
        seen, results = set(), []
        for q in (
            f"{country} disaster today",
            f"{country} earthquake flood landslide killed",
            f"{country} cyclone avalanche wildfire heatwave glacier breaking news",
        ):
            for r in tavily_news(q):
                if r.get("url") and r["url"] not in seen:
                    seen.add(r["url"])
                    results.append(to_source(r))
        if not results:
            print(f"    [{country}] no articles returned from search")
            continue
        print(f"    [{country}] {len(results)} articles from search")

        numbered = "\n\n".join(
            f"[{i}] ({s['domain']}, published {s['published']}) {s['title']}\n{s['snippet']}"
            for i, s in enumerate(results)
        )
        prompt = (
            f"Today's date is {today} (UTC). Below are news search results about {country}.\n"
            f"Extract DISTINCT real NATURAL disaster events in {country}. Natural means earthquakes, "
            f"floods, cyclones, storms, landslides, wildfires, heat or cold waves, drought, "
            f"avalanches, glacial floods, tsunamis, volcanoes, lightning. Industrial accidents, "
            f"building or warehouse fires, explosions, crashes, terrorism and conflict are NOT natural "
            f"disasters: set is_natural_disaster to false for them. For each event, set event_date to "
            f"the day the disaster itself OCCURRED, and set report_type carefully.\n\n"
            f"IMPORTANT: An article published recently is NOT the same as a recent disaster. "
            f"Updated death tolls, bodies identified, missing people declared dead, rescue or "
            f"reconstruction news, funding, protests and risk warnings about an EARLIER disaster "
            f"must be follow_up, retrospective or forecast_or_risk, not new_event. Only use "
            f"new_event when the disaster itself happened within the last {MAX_AGE_DAYS} days.\n"
            f"Ignore opinion pieces and events outside {country}. Do not invent details; use only "
            f"what the sources say. If the occurrence date is unclear, set event_date to null. "
            f"Merge reports of the SAME event into one entry and list every supporting source id, but "
            f"NEVER merge events that differ in place or date: those are separate entries.\n\n"
            f"{numbered}"
        )
        try:
            extracted: ExtractionResult = structured_invoke(SEARCH_MODEL, ExtractionResult, prompt)
        except Exception as e:
            print(f"[search] LLM extraction failed for {country}: {e}")
            continue
        print(f"    [{country}] extractor returned {len(extracted.events)} events")

        for ev in extracted.events:
            d = ev.model_dump()
            if not event_is_recent(d):
                print(f"    [skip] {d['title']} (natural={d['is_natural_disaster']}, type={d['report_type']}, event_date={d['event_date']})")
                continue
            d["sources"] = [results[i] for i in ev.source_ids if 0 <= i < len(results)]
            d.pop("source_ids")
            d["sources"] += authoritative_sources(d, quakes)
            candidates.append(d)

    return candidates


# --------------------------------------------------------------------------
# TOOL 2: verify_event
# --------------------------------------------------------------------------
def layer1_checks(event: dict) -> dict:
    sources = event["sources"]
    domains = {s["domain"] for s in sources if s["domain"] and not is_syndication(s["domain"])}
    has_trusted = any(is_trusted(d) for d in domains)

    age_days = event_age_days(event)
    fresh = event.get("report_type") == "new_event" and age_days is not None and 0 <= age_days <= MAX_AGE_DAYS

    # informational only: how recent the newest article is
    report_dates = [d for d in (parse_date(s.get("published")) for s in sources) if d]
    latest_report_age_hours = None
    if report_dates:
        latest_report_age_hours = round((today_utc() - max(report_dates)).total_seconds() / 3600, 1)

    return {
        "distinct_domains": len(domains),
        "has_trusted": has_trusted,
        "event_age_days": age_days,
        "latest_report_age_hours": latest_report_age_hours,
        "fresh": fresh,
    }


def layer2_judge(event: dict) -> JudgeResult:
    srcs = "\n\n".join(
        f"[{i}] {s['domain']} | published {s['published']} | {s['title']}\n{s['snippet']}"
        for i, s in enumerate(event["sources"])
    )
    prompt = (
        f"Today's date is {today_utc().strftime('%A %Y-%m-%d')} (UTC). You are a skeptical "
        "fact-checking judge. A claim about a disaster was extracted by another system. Using "
        "ONLY the sources below, decide:\n"
        "1) same_event: do multiple independent sources describe the same real event as the claim?\n"
        f"2) occurred_within_window: did the disaster ITSELF occur within the last {MAX_AGE_DAYS} "
        "days? Recent articles about an older disaster (updated toll, identification of victims, "
        "recovery, funding, anniversaries) mean this is FALSE.\n"
        "Lower the confidence if sources disagree on location, date, or casualty numbers, if all "
        "reports trace back to one outlet, or if the claim has details the sources do not support.\n\n"
        f"CLAIM:\nTitle: {event['title']}\nType: {event['type']}\nCountry: {event['country']}\n"
        f"Location: {event['location']}\nClaimed event date: {event.get('event_date')}\n"
        f"Summary: {event['summary']}\n\nSOURCES:\n{srcs}"
    )
    return structured_invoke(VERIFY_MODEL, JudgeResult, prompt)


@tool
def verify_event(event: dict) -> dict:
    """Verify a candidate disaster event. Returns the event with a `verification`
    block; `verification.verified` is True only if it passes all checks."""
    l1 = layer1_checks(event)
    if not l1["fresh"] or not event["sources"]:
        event["verification"] = {
            "verified": False, "layer1": l1,
            "reason": "disaster not within the recent window, not a new event, or no sources",
        }
        return event

    try:
        j = layer2_judge(event)
    except Exception as e:
        event["verification"] = {"verified": False, "layer1": l1, "reason": f"judge failed: {e}"}
        return event

    borderline = (
        BORDERLINE_LOW <= j.confidence <= CONFIDENCE_THRESHOLD
        or l1["distinct_domains"] < MIN_DISTINCT_DOMAINS
        or not l1["has_trusted"]
    ) and j.same_event and j.occurred_within_window

    # Layer 3: exactly one extra search, only for borderline cases
    if borderline:
        extra = tavily_news(f"{event['title']} {event['location']} {event['country']}", max_results=6)
        known = {s["url"] for s in event["sources"]}
        event["sources"] += [to_source(r) for r in extra if r.get("url") and r["url"] not in known]
        l1 = layer1_checks(event)
        try:
            j = layer2_judge(event)
        except Exception:
            pass

    verified = (
        j.same_event
        and j.occurred_within_window
        and l1["fresh"]
        and l1["distinct_domains"] >= MIN_DISTINCT_DOMAINS
        and l1["has_trusted"]
        and j.confidence > CONFIDENCE_THRESHOLD
    )
    event["verification"] = {
        "verified": verified,
        "layer1": l1,
        "confidence": j.confidence,
        "same_event": j.same_event,
        "occurred_within_window": j.occurred_within_window,
        "conflicts": j.conflicts,
        "reasoning": j.reasoning,
        "used_extra_search": borderline,
    }
    return event


# --------------------------------------------------------------------------
# TOOL 3: classify_urgency
# --------------------------------------------------------------------------
_classifier = None


def get_classifier():
    global _classifier
    if _classifier is None:
        from transformers import pipeline  # lazy: heavy import
        _classifier = pipeline("zero-shot-classification", model=NLI_MODEL)
    return _classifier


def max_level(a: str, b: str) -> str:
    return a if LEVEL_RANK[a] >= LEVEL_RANK[b] else b


def deterministic_floor(event: dict) -> tuple[str, list[str]]:
    """Rule-based minimum level. Returns (floor_level, reasons)."""
    text = " ".join([event["title"], event["summary"]] + [s["snippet"] for s in event["sources"]])
    floor, reasons = "moderate", []

    if event["type"] == "earthquake":
        mags = [float(x) for x in re.findall(r"(?:magnitude|\bM)\s?(\d(?:\.\d)?)", text, re.I)]
        if mags:
            mag = max(mags)
            if mag >= 7.5:
                floor, reasons = max_level(floor, "critical"), reasons + [f"M{mag} earthquake"]
            elif mag >= 7.0:
                floor, reasons = max_level(floor, "high"), reasons + [f"M{mag} earthquake"]

    deaths = [
        int(n.replace(",", ""))
        for n in re.findall(
            r"(\d[\d,]*)\s+(?:people\s+)?(?:were\s+)?(?:dead|killed|died|deaths|lives)", text, re.I
        )
    ]
    deaths += [
        int(n.replace(",", ""))
        for n in re.findall(r"(?:killed|death toll (?:rises to|reaches|of))\s+(\d[\d,]*)", text, re.I)
    ]
    if deaths:
        n = max(deaths)
        if n >= 100:
            floor, reasons = max_level(floor, "critical"), reasons + [f"{n} deaths reported"]
        elif n >= 10:
            floor, reasons = max_level(floor, "high"), reasons + [f"{n} deaths reported"]
    return floor, reasons


@tool
def classify_urgency(event: dict) -> dict:
    """Classify a verified disaster as moderate / high / critical using zero-shot NLI
    plus deterministic overrides."""
    v = event.get("verification", {})
    text = (
        f"{event['title']}. {event['summary']} "
        + " ".join(s["snippet"][:200] for s in event["sources"][:3])
        + f" {v.get('reasoning', '')}"
    )[:1500]

    out = get_classifier()(
        text,
        candidate_labels=list(LABEL_TO_LEVEL),
        hypothesis_template="This disaster is {}.",
    )
    model_level = LABEL_TO_LEVEL[out["labels"][0]]
    score = float(out["scores"][0])

    floor, reasons = deterministic_floor(event)
    final = max_level(model_level, floor)

    event["urgency"] = {
        "level": final,
        "model_level": model_level,
        "model_score": round(score, 3),
        "all_scores": {LABEL_TO_LEVEL[l]: round(s, 3) for l, s in zip(out["labels"], out["scores"])},
        "overridden": final != model_level,
        "override_reasons": reasons,
    }
    return event


# --------------------------------------------------------------------------
# Pipeline
# --------------------------------------------------------------------------
def run_pipeline() -> list[dict]:
    print(f"[1] Searching for disasters that occurred in the last {MAX_AGE_DAYS} day(s)...")
    candidates = search_disaster_news.invoke({"countries": COUNTRIES})
    print(f"    {len(candidates)} candidate events")

    verified_events = []
    for ev in candidates:
        print(f"[2] Verifying: {ev['title']} (event_date={ev['event_date']})")
        ev = verify_event.invoke({"event": ev})
        if not ev["verification"]["verified"]:
            why = ev["verification"].get("reasoning") or ev["verification"].get("reason", "")
            print(f"    -> dropped. {why}")
            continue
        print("    -> verified")
        print("[3] Classifying urgency...")
        ev = classify_urgency.invoke({"event": ev})
        print(f"    -> {ev['urgency']['level']}")
        verified_events.append(ev)

    verified_events.sort(key=lambda e: LEVEL_RANK[e["urgency"]["level"]], reverse=True)
    return verified_events


if __name__ == "__main__":
    results = run_pipeline()
    with open("verified_disasters.json", "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2, ensure_ascii=False, default=str)
    print(json.dumps(results, indent=2, ensure_ascii=False, default=str))
    print(f"\nSaved {len(results)} verified events to verified_disasters.json")