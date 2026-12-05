# Agents Implementation Plan

This document maps `reference/disaster_agents.py` to NestJS services using LangChain JS and Transformers.js.

## 1. Configuration and Constants

`api/constants/disaster.constants.ts`:

```ts
export const COUNTRIES = ['Nepal', 'India', 'China'] as const;
export const SEARCH_MODEL = process.env.GROQ_SEARCH_MODEL ?? 'qwen/qwen3.8-27b';
export const VERIFY_MODEL = process.env.GROQ_VERIFY_MODEL ?? 'openai/gpt-oss-20b';
export const NLI_MODEL =
  process.env.NLI_MODEL ?? 'typeform/distilbert-base-uncased-mnli';
export const MAX_AGE_DAYS = Number(process.env.MAX_AGE_DAYS ?? 3);
export const MIN_DISTINCT_DOMAINS = 2;
export const CONFIDENCE_THRESHOLD = 0.7;
export const BORDERLINE_LOW = 0.5;
```

Also include:

- `TRUSTED_DOMAINS` and `SYNDICATION_DOMAINS` sets (copy from Python).
- `BBOX` per country for USGS.
- `LEVELS = ['moderate', 'high', 'critical']` and `LEVEL_RANK`.
- `LABEL_TO_LEVEL` for the NLI candidate labels.

## 2. Schemas (zod)

`api/agents/schemas/extracted-event.schema.ts`:

```ts
import { z } from 'zod';

export const disasterTypeSchema = z.enum([
  'earthquake', 'flood', 'cyclone', 'storm', 'landslide', 'wildfire',
  'heatwave', 'cold_wave', 'drought', 'avalanche', 'glacial_lake_outburst',
  'tsunami', 'volcanic_eruption', 'lightning', 'other_natural',
]);

export const extractedEventSchema = z.object({
  title: z.string(),
  is_natural_disaster: z.boolean(),
  type: disasterTypeSchema,
  country: z.enum(['Nepal', 'India', 'China']),
  location: z.string(),
  event_date: z.string().nullable(),
  report_type: z.enum([
    'new_event', 'follow_up', 'retrospective', 'forecast_or_risk', 'other',
  ]),
  summary: z.string(),
  source_ids: z.array(z.number().int()),
});

export const extractionResultSchema = z.object({
  events: z.array(extractedEventSchema),
});
```

`api/agents/schemas/judge-result.schema.ts`:

```ts
export const judgeResultSchema = z.object({
  same_event: z.boolean(),
  occurred_within_window: z.boolean(),
  confidence: z.number().min(0).max(1),
  conflicts: z.array(z.string()),
  reasoning: z.string(),
});
```

Use the same field descriptions as the Python `Field(description=...)` so model behavior stays close.

## 3. Clients

### Groq client

`api/agents/clients/groq.client.ts` wraps `@langchain/groq` `ChatGroq`.

- Two factories: `getSearchLlm()` and `getVerifyLlm()` using `SEARCH_MODEL` and `VERIFY_MODEL`, both `temperature: 0`, `maxRetries: 3`.
- A `structuredInvoke(model, schema, prompt)` helper mirrors the Python fallback strategy: try `json_schema`, then `function_calling`, then `json_mode`.
- With `json_mode`, append the JSON schema and a strict instruction to the prompt.
- Throw a clear error if all methods fail.

```ts
const result = await llm
  .withStructuredOutput(schema, { method })
  .invoke(prompt);
```

### Tavily client

`api/agents/clients/tavily.client.ts` wraps `@langchain/tavily` `TavilySearch`.

- `max_results` default 8.
- `topic: 'news'`.
- `time_range` derived from `MAX_AGE_DAYS`: `day` (<=1), `week` (<=7), else `month`.
- `exclude_domains` = sorted `SYNDICATION_DOMAINS`.
- On failure, return `[]` and log a warning (never throw).
- Map results to `{ url, domain, title, snippet (<=600 chars), published }`.

### USGS client

`api/agents/clients/usgs.client.ts` uses global `fetch`.

- Endpoint: `https://earthquake.usgs.gov/fdsnws/event/1/query`.
- Params: `format=geojson`, `starttime`, `minmagnitude=4.5`, country bbox, `orderby=time`.
- `starttime` = today UTC minus `MAX_AGE_DAYS + 2` days.
- On failure, return `[]`.
- Map features to `{ mag, place, time, url }`.

## 4. Tool 1: Search Agent

`api/agents/search-disaster.agent.ts`

Steps per country:

1. Fetch USGS quakes for the country (bbox lookup).
2. Run three Tavily queries (today disaster; earthquake/flood/landslide killed; cyclone/avalanche/wildfire/heatwave/glacier breaking news).
3. Deduplicate results by URL.
4. Build numbered source block: `[i] (domain, published) title\nsnippet`.
5. Call `structuredInvoke(SEARCH_MODEL, extractionResultSchema, prompt)` with the same extraction instructions and date rules as Python.
6. For each extracted event:
   - Apply `eventIsRecent`:
     - `is_natural_disaster === true`
     - `report_type === 'new_event'`
     - `event_date` resolves to age `0..MAX_AGE_DAYS`
   - Attach sources by `source_ids`.
   - Remove `source_ids`.
   - Append authoritative USGS source when applicable.
7. Return candidate events.

Helpers to port verbatim:

- `todayUtc`, `parseDate`, `eventAgeDays`, `eventIsRecent`.
- `domainOf`, `isTrusted`, `isSyndication`.
- `authoritativeSources(event, quakes)`:
  - Only for `type === 'earthquake'`.
  - Parse reported magnitude from title/summary.
  - Match by time window (2 days), magnitude (+/-0.4) or location token overlap.
  - Return a synthetic `earthquake.usgs.gov` source.

Key rules preserved:

- Fresh articles about older disasters are dropped (report_type + event date window).
- Never merge events that differ in place or date.
- Industrial accidents, fires, explosions, crashes, terrorism and conflict are not natural disasters.

## 5. Tool 2: Verify Agent

`api/agents/verify-disaster.agent.ts`

Layer 1 checks (`layer1Checks(event)`):

- `distinct_domains`: unique non-syndication domains.
- `has_trusted`: any domain trusted.
- `event_age_days`: whole days since event date.
- `latest_report_age_hours`: informational.
- `fresh`: `new_event` and age in `0..MAX_AGE_DAYS`.

Layer 2 judge (`layer2Judge(event)`):

- Build numbered source block.
- Prompt uses `VERIFY_MODEL` and the skeptical fact-checking instructions.
- `structuredInvoke(VERIFY_MODEL, judgeResultSchema, prompt)`.

Verification flow:

1. Run layer 1.
2. If not `fresh` or no sources → `verified: false` with reason.
3. Run judge; on failure → `verified: false` with reason.
4. `borderline` when:
   - confidence in `[BORDERLINE_LOW, CONFIDENCE_THRESHOLD]`, OR
   - `distinct_domains < MIN_DISTINCT_DOMAINS`, OR
   - no trusted domain;
   - AND `same_event` AND `occurred_within_window`.
5. If borderline, run exactly one extra Tavily search, append new sources, re-run layer 1 and judge.
6. `verified` = all of:
   - `same_event`
   - `occurred_within_window`
   - `layer1.fresh`
   - `distinct_domains >= MIN_DISTINCT_DOMAINS`
   - `has_trusted`
   - `confidence > CONFIDENCE_THRESHOLD`

Store the `verification` block on the event.

## 6. Tool 3: Classify Agent

`api/agents/classify-urgency.agent.ts`

### NLI classifier

Use Transformers.js, lazily initialized singleton:

```ts
import { pipeline, type ZeroShotClassificationPipeline } from '@huggingface/transformers';

let classifier: ZeroShotClassificationPipeline | null = null;

async function getClassifier() {
  if (!classifier) {
    classifier = await pipeline('zero-shot-classification', NLI_MODEL, {
      device: process.env.NLI_DEVICE ?? 'cpu',
    });
  }
  return classifier;
}
```

Classification:

```ts
const output = await (await getClassifier())(text, Object.keys(LABEL_TO_LEVEL), {
  hypothesis_template: 'This disaster is {}.',
});
const modelLevel = LABEL_TO_LEVEL[output.labels[0]];
const score = Number(output.scores[0]);
```

`text` = title + summary + first 3 source snippets (200 chars each) + verification reasoning, truncated to 1500 chars.

### Deterministic floor

Port `deterministicFloor(event)`:

- Earthquake magnitude from text:
  - `>= 7.5` → critical
  - `>= 7.0` → high
- Death counts from regexes:
  - `>= 100` → critical
  - `>= 10` → high

Final level = max(model level, deterministic floor).

Store `urgency`:

```ts
{
  level,
  model_level,
  model_score,
  all_scores,
  overridden: level !== model_level,
  override_reasons,
}
```

## 7. Orchestration

`api/pipeline/disaster-pipeline.service.ts`

```text
run():
  candidates = searchAgent.search()
  verified = []
  for candidate in candidates:
    verifiedEvent = verifyAgent.verify(candidate)
    if not verifiedEvent.verification.verified: continue
    classified = classifyAgent.classify(verifiedEvent)
    verified.push(classified)
  sort verified by urgency rank desc
  for event in verified:
    fingerprint = hash(...)
    inserted = repository.insertIfNew(event, fingerprint)
    if inserted:
      enqueue admin alert mail job
  return summary
```

The pipeline returns a summary (`scanned`, `verified`, `inserted`, `skipped`) for logging and the manual-trigger response.

The BullMQ processor (`disaster-pipeline.processor.ts`) calls `run()` and maps thrown errors to job failures so BullMQ retries with backoff.

## 8. Python to NestJS Mapping

| Python | NestJS |
| --- | --- |
| `ChatGroq` | `@langchain/groq` `ChatGroq` |
| `TavilySearch` | `@langchain/tavily` `TavilySearch` |
| `requests.get` (USGS) | global `fetch` |
| `pydantic` models | `zod` schemas |
| `with_structured_output` | `withStructuredOutput` |
| `transformers.pipeline('zero-shot-classification')` | `@huggingface/transformers` `pipeline` |
| `@tool` functions | injectable agent services |
| `run_pipeline()` | `DisasterPipelineService.run()` |
| `verified_disasters.json` | `Disaster` Prisma rows |

## 9. Error Handling

- Tavily and USGS failures degrade to empty results; the run continues.
- A single country extraction failure does not abort other countries.
- A single candidate verification failure marks that candidate unverified.
- The NLI model load failure fails the classify step for that event and is recorded; the pipeline continues.
- All agent errors are logged with context but never include API keys.

## 10. Testing

- Mock `ChatGroq`, `TavilySearch` and USGS `fetch`.
- Assert recent-window filtering and `report_type` rules.
- Assert trusted/syndication domain logic.
- Assert deterministic floor overrides.
- Mock the Transformers pipeline to avoid downloading weights in CI.
