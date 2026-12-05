import { type FormEvent, useMemo, useState } from 'react'
import { AppHeader } from '../components/AppHeader'
import { CITIZEN_EVENTS } from '../lib/data'
import { LABEL, RANK, when } from '../lib/format'
import type { Disaster } from '../lib/types'

type Country = 'all' | 'Nepal' | 'India' | 'China'

const COUNTRIES: Country[] = ['all', 'Nepal', 'India', 'China']

const reportedBy = (e: Disaster) =>
  `Reported by ${e.sources.map((s) => s.domain).join(', ')}`

export const CitizenPage = () => {
  const [country, setCountry] = useState<Country>('all')
  const [subscribed, setSubscribed] = useState(false)

  const filtered = useMemo(
    () =>
      CITIZEN_EVENTS.filter(
        (e) => country === 'all' || e.country === country,
      ).sort(
        (a, b) =>
          (RANK[b.urgency.level] ?? 0) - (RANK[a.urgency.level] ?? 0) ||
          (b.sentAt ?? 0) - (a.sentAt ?? 0),
      ),
    [country],
  )

  const [lead, ...rest] = filtered

  const onSubscribe = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    e.currentTarget.reset()
    setSubscribed(true)
  }

  return (
    <>
      <AppHeader
        label="Citizen"
        links={[
          { to: '/', label: 'Home' },
          { to: '/admin', label: 'Admin' },
        ]}
      />

      <main className="mx-auto max-w-3xl px-5 pb-16 pt-8 lg:pt-12">
        <h1 className="font-display text-3xl font-bold leading-tight lg:text-4xl">
          What's happening in Nepal, India and China
        </h1>
        <p className="mt-2 max-w-[60ch] text-muted">
          Recent disasters that were checked against more than one news source.
          These are the same updates sent by email.
        </p>

        <div className="mt-6 flex flex-wrap gap-2">
          {COUNTRIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCountry(c)}
              aria-pressed={country === c}
              className={`rounded-full border px-3.5 py-1 text-sm transition ${
                country === c
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-line text-muted hover:text-ink'
              }`}
            >
              {c === 'all' ? 'All countries' : c}
            </button>
          ))}
        </div>

        {lead ? (
          <>
            <article
              className={`sev-${lead.urgency.level} bar pop mt-6 rounded-lg p-6 lg:p-8`}
              style={{ color: 'var(--on)' }}
            >
              <p className="text-sm font-semibold">
                {LABEL[lead.urgency.level]} urgency, {when(lead).toLowerCase()}
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold leading-tight lg:text-[40px]">
                {lead.title}
              </h2>
              <p className="mt-1 font-medium opacity-90">
                {lead.location}, {lead.country}
              </p>
              <p className="mt-4 max-w-[60ch] text-[17px] leading-relaxed">
                {lead.summary}
              </p>
              <p className="mt-4 text-sm opacity-90">{reportedBy(lead)}</p>
            </article>

            {rest.length > 0 && (
              <section className="mt-12">
                <h2 className="font-display text-xl font-bold">
                  Earlier updates
                </h2>
                <div className="mt-2 border-t border-line">
                  {rest.map((e) => (
                    <article
                      key={e.id}
                      className={`sev-${e.urgency.level} grid gap-1 border-b border-line py-6 sm:grid-cols-[130px_1fr] sm:gap-6`}
                    >
                      <div>
                        <p className="text-sm text-muted">
                          {when(e)}
                          <br />
                          <span className="txt-c text-sm font-semibold">
                            {LABEL[e.urgency.level]}
                          </span>
                        </p>
                      </div>
                      <div>
                        <h3 className="font-display text-xl font-bold leading-snug">
                          {e.title}
                        </h3>
                        <p className="mt-0.5 text-sm text-muted">
                          {e.location}, {e.country}
                        </p>
                        <p className="mt-2 max-w-[62ch] text-[15px] leading-relaxed">
                          {e.summary}
                        </p>
                        <p className="mt-2 text-sm text-muted">
                          {reportedBy(e)}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <p className="mt-8 rounded-lg border border-line bg-surface p-6 text-center text-muted">
            No updates for this country right now.
          </p>
        )}

        <form
          id="sub"
          className="mt-12 rounded-lg border border-line bg-surface p-6"
          onSubmit={onSubscribe}
        >
          <label htmlFor="sub-email" className="font-display text-xl font-bold">
            Get updates by email
          </label>
          <p className="mt-1 text-sm text-muted">
            Enter your email address to receive these alerts.
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              id="sub-email"
              type="email"
              required
              placeholder="Email address"
              className="min-w-0 flex-1 rounded border border-line bg-paper px-3 py-2.5 outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="rounded bg-accent px-5 py-2.5 font-semibold text-accent-ink transition hover:opacity-90"
            >
              Subscribe
            </button>
          </div>
          {subscribed && (
            <p className="mt-3 text-sm font-medium text-accent" role="status">
              Subscribed — you'll get these updates by email.
            </p>
          )}
        </form>
      </main>
    </>
  )
}
