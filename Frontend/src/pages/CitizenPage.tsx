import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { Link } from 'react-router'
import { AppHeader } from '../components/AppHeader'
import {
  ArrowDownIcon,
  MailIcon,
  MapPinIcon,
  ShieldCheckIcon,
} from '../components/Icons'
import { UrgencyScale } from '../components/UrgencyScale'
import { toDisaster } from '../lib/adapters'
import { api, getErrorMessage } from '../lib/api'
import { longDate, nice, RANK, when } from '../lib/format'
import type { Disaster } from '../lib/types'

type Country = 'all' | 'Nepal' | 'India' | 'China'

const COUNTRIES: Country[] = ['all', 'Nepal', 'India', 'China']

export const CitizenPage = () => {
  const [country, setCountry] = useState<Country>('all')
  const [events, setEvents] = useState<Disaster[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [subscribing, setSubscribing] = useState(false)
  const [subscribeMessage, setSubscribeMessage] = useState<string | null>(null)
  const [subscribeError, setSubscribeError] = useState<string | null>(null)

  const loadEvents = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setLoadError(null)

    try {
      const data = await api.disasters.public(signal)
      setEvents(data.map((item) => toDisaster(item, 'public')))
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setLoadError(getErrorMessage(error))
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadEvents(controller.signal)
    return () => controller.abort()
  }, [loadEvents])

  const countryCounts = useMemo(() => {
    const counts: Record<Country, number> = {
      all: events.length,
      Nepal: 0,
      India: 0,
      China: 0,
    }

    for (const event of events) {
      if (
        event.country === 'Nepal' ||
        event.country === 'India' ||
        event.country === 'China'
      ) {
        counts[event.country] += 1
      }
    }

    return counts
  }, [events])

  const filtered = useMemo(
    () =>
      events
        .filter((event) => country === 'all' || event.country === country)
        .sort(
          (a, b) =>
            (RANK[b.urgency.level] ?? 0) - (RANK[a.urgency.level] ?? 0) ||
            (b.sentAt ?? 0) - (a.sentAt ?? 0),
        ),
    [country, events],
  )

  const [lead, ...rest] = filtered

  const onSubscribe = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = email.trim()
    if (!trimmed || subscribing) return

    setSubscribing(true)
    setSubscribeError(null)
    setSubscribeMessage(null)

    try {
      const response = await api.subscribers.subscribe(trimmed)
      setSubscribeMessage(response.message)
      setEmail('')
    } catch (error) {
      setSubscribeError(getErrorMessage(error))
    } finally {
      setSubscribing(false)
    }
  }

  return (
    <>
      <AppHeader
        label="Citizen"
        links={[
          { to: '#sub', label: 'Email alerts' },
          { to: '/admin', label: 'Admin' },
        ]}
      />

      <main className="mx-auto max-w-6xl px-5 pb-20 pt-8 sm:px-8 lg:pt-12">
        <section aria-labelledby="page-title">
          <h1
            id="page-title"
            className="max-w-[24ch] font-display text-[2rem] font-bold leading-[1.08] tracking-[-0.025em] sm:text-[2.6rem] lg:text-[3.1rem]"
          >
            What’s happening in Nepal, India and China
          </h1>
          <p className="mt-3 max-w-[60ch] text-[16px] leading-relaxed text-muted">
            Recent landslides, earthquakes, and floods checked against more than
            one independent news source. These are the same verified dispatches
            sent by email.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
            <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0">
              <legend className="sr-only">Filter updates by country</legend>
              {COUNTRIES.map((c) => {
                const active = country === c
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCountry(c)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                      active
                        ? 'border-accent bg-accent text-accent-ink'
                        : 'border-line bg-surface text-muted hover:border-ink/30 hover:text-ink'
                    }`}
                  >
                    <span>{c === 'all' ? 'All countries' : c}</span>
                    <span
                      className={`tabular-nums text-xs ${
                        active ? 'opacity-85' : 'text-muted'
                      }`}
                    >
                      {countryCounts[c]}
                    </span>
                  </button>
                )
              })}
            </fieldset>

            <a
              href="#sub"
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink transition hover:border-accent hover:text-accent"
            >
              <MailIcon className="h-4 w-4 text-accent" />
              <span>Email alerts</span>
              <ArrowDownIcon className="h-3.5 w-3.5 text-muted" />
            </a>
          </div>
        </section>

        {loading ? (
          <p
            className="mt-8 rounded-xl border border-line bg-surface p-8 text-center text-muted"
            role="status"
          >
            Loading verified updates…
          </p>
        ) : loadError ? (
          <div className="mt-8 rounded-xl border border-line bg-surface p-8 text-center">
            <p className="text-muted">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadEvents()}
              className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:opacity-90"
            >
              Try again
            </button>
          </div>
        ) : lead ? (
          <>
            <article
              key={lead.id}
              className="pop mt-8 grid grid-cols-1 overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-12"
            >
              <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
                <div>
                  <h2 className="font-display text-2xl font-bold leading-[1.12] tracking-[-0.02em] sm:text-[2.15rem]">
                    {lead.title}
                  </h2>

                  <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted">
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                      <MapPinIcon className="h-4 w-4 text-accent" />
                      {lead.location}, {lead.country}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {longDate(lead)} ({when(lead).toLowerCase()})
                    </span>
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-line py-3.5">
                    <span className={`sev-${lead.urgency.level}`}>
                      <UrgencyScale level={lead.urgency.level} />
                    </span>
                    <span className="capitalize text-sm font-medium text-muted">
                      {nice(lead.type)}
                    </span>
                  </div>

                  <p className="mt-5 max-w-[60ch] text-[17px] leading-relaxed text-ink/95">
                    {lead.summary}
                  </p>
                </div>
              </div>

              <aside className="flex flex-col justify-between border-t border-line bg-paper/50 p-6 sm:p-8 lg:col-span-5 lg:border-l lg:border-t-0">
                <div>
                  <div className="flex items-baseline justify-between gap-4 border-b border-line pb-3">
                    <h3 className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-[-0.01em]">
                      <ShieldCheckIcon className="h-4 w-4 text-accent" />
                      <span>Source verification</span>
                    </h3>
                    {lead.verification ? (
                      <span className="font-display text-2xl font-bold tabular-nums text-accent">
                        {Math.round(lead.verification.confidence * 100)}%
                      </span>
                    ) : (
                      <span className="text-sm font-medium text-muted">
                        {lead.sources.length}{' '}
                        {lead.sources.length === 1 ? 'source' : 'sources'}
                      </span>
                    )}
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-muted">
                    {lead.verification?.reasoning ??
                      `This dispatch is corroborated by ${lead.sources.length} independent ${
                        lead.sources.length === 1 ? 'source' : 'sources'
                      }.`}
                  </p>
                </div>

                <ul
                  className="mt-6 divide-y divide-line border-y border-line"
                  aria-label="Corroborating sources"
                >
                  {lead.sources.map((source, index) => (
                    <li
                      key={source.url ?? `${source.domain}-${index}`}
                      className="flex items-center justify-between gap-4 py-2.5 text-sm"
                    >
                      <span className="font-medium text-ink">
                        {source.title ?? source.domain}
                      </span>
                      <span className="text-right text-xs text-muted">
                        {source.domain}
                      </span>
                    </li>
                  ))}
                </ul>
              </aside>
            </article>

            {rest.length > 0 && (
              <section className="mt-14" aria-labelledby="earlier-heading">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2
                    id="earlier-heading"
                    className="font-display text-2xl font-bold tracking-[-0.015em]"
                  >
                    Earlier verified updates
                  </h2>
                  <span className="tabular-nums text-sm text-muted">
                    {rest.length} additional{' '}
                    {rest.length === 1 ? 'dispatch' : 'dispatches'}
                  </span>
                </div>

                <div className="mt-4 divide-y divide-line border-y border-line">
                  {rest.map((event) => (
                    <article
                      key={event.id}
                      className="grid grid-cols-1 gap-4 py-7 md:grid-cols-[200px_1fr] md:gap-8"
                    >
                      <div className="flex flex-col gap-2">
                        <span className={`sev-${event.urgency.level}`}>
                          <UrgencyScale level={event.urgency.level} />
                        </span>
                        <p className="tabular-nums text-sm text-muted">
                          {longDate(event)}
                          <br />
                          <span className="text-xs">
                            {when(event)} ·{' '}
                            <span className="capitalize">
                              {nice(event.type)}
                            </span>
                          </span>
                        </p>
                      </div>

                      <div>
                        <h3 className="font-display text-xl font-bold leading-snug tracking-[-0.01em]">
                          {event.title}
                        </h3>

                        <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-muted">
                          <MapPinIcon className="h-3.5 w-3.5 text-accent" />
                          <span>
                            {event.location}, {event.country}
                          </span>
                        </p>

                        <p className="mt-3 max-w-[64ch] text-[15px] leading-relaxed text-ink/90">
                          {event.summary}
                        </p>

                        <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                          <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
                          <span>
                            Confirmed by{' '}
                            {event.sources
                              .map((source) =>
                                source.title
                                  ? `${source.title} (${source.domain})`
                                  : source.domain,
                              )
                              .join(', ')}
                          </span>
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <p className="mt-8 rounded-xl border border-line bg-surface p-8 text-center text-muted">
            No updates for this country right now.
          </p>
        )}

        <section id="sub" className="mt-16" aria-labelledby="sub-heading">
          <form
            className="grid grid-cols-1 gap-8 rounded-xl border border-line bg-surface p-6 sm:p-8 lg:grid-cols-12 lg:items-center"
            onSubmit={onSubscribe}
          >
            <div className="lg:col-span-5">
              <h2
                id="sub-heading"
                className="font-display text-2xl font-bold tracking-[-0.015em]"
              >
                Get verified updates by email
              </h2>
              <p className="mt-2 max-w-[46ch] text-sm leading-relaxed text-muted">
                Subscribe once and receive every verified alert from Nepal,
                India and China. Confirm your address from the email we send.
              </p>
            </div>

            <div className="lg:col-span-7">
              <div className="flex flex-col gap-3 sm:flex-row">
                <label htmlFor="sub-email" className="sr-only">
                  Email address
                </label>
                <input
                  id="sub-email"
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.org"
                  className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-3.5 py-2.5 text-[15px] text-ink outline-none transition placeholder:text-muted focus:border-accent"
                />
                <button
                  type="submit"
                  disabled={subscribing}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <MailIcon className="h-4 w-4" />
                  <span>{subscribing ? 'Subscribing…' : 'Subscribe'}</span>
                </button>
              </div>

              {subscribeMessage && (
                <p
                  className="mt-3 text-sm font-medium text-accent"
                  role="status"
                >
                  {subscribeMessage}
                </p>
              )}

              {subscribeError && (
                <p
                  className="mt-3 text-sm font-medium text-red-600"
                  role="alert"
                >
                  {subscribeError}
                </p>
              )}

              <p className="mt-3 text-xs text-muted">
                Double opt-in: check your inbox to confirm your subscription.
              </p>
            </div>
          </form>
        </section>
      </main>

      <footer className="border-t border-line bg-surface/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm text-muted sm:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-display font-bold text-ink">
              Disaster Watch
            </span>
            <span aria-hidden="true">·</span>
            <span>Multi-source verified alerts for Nepal, India and China</span>
          </div>
          <Link
            to="/admin"
            className="font-medium text-ink underline decoration-line transition hover:text-accent hover:decoration-accent"
          >
            Admin verification queue
          </Link>
        </div>
      </footer>
    </>
  )
}
