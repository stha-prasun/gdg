import { useEffect, useMemo, useState } from 'react'
import { AppHeader } from '../components/AppHeader'
import { ConfirmModal } from '../components/ConfirmModal'
import { Toast } from '../components/Toast'
import { UrgencyScale } from '../components/UrgencyScale'
import { useToast } from '../hooks/useToast'
import { signOut } from '../lib/auth'
import { ADMIN_EVENTS } from '../lib/data'
import { ageDays, LABEL, longDate, nice, RANK, when } from '../lib/format'
import type { Disaster } from '../lib/types'

type Tab = 'pending' | 'sent' | 'held'
type Country = 'all' | 'Nepal' | 'India' | 'China'
type Action = 'send' | 'hold' | 'restore'

const TABS: { key: Tab; label: string }[] = [
  { key: 'pending', label: 'Awaiting decision' },
  { key: 'sent', label: 'Sent' },
  { key: 'held', label: 'Held back' },
]

const COUNTRIES: Country[] = ['all', 'Nepal', 'India', 'China']

const ACTION_COPY: Record<
  Action,
  { title: string; body: string; ok: string; toast: string }
> = {
  send: {
    title: 'Send this alert?',
    body: 'Subscribers in the selected countries will receive this by email right now.',
    ok: 'Send alert',
    toast: 'Alert sent to subscribers',
  },
  hold: {
    title: 'Hold this back?',
    body: 'It stays in your queue and nobody is notified. You can restore it later.',
    ok: 'Hold back',
    toast: 'Alert held back',
  },
  restore: {
    title: 'Restore this alert?',
    body: 'It goes back to the awaiting-decision queue.',
    ok: 'Restore',
    toast: 'Alert restored to the queue',
  },
}

export const AdminPage = () => {
  const [events, setEvents] = useState<Disaster[]>(ADMIN_EVENTS)
  const [tab, setTab] = useState<Tab>('pending')
  const [country, setCountry] = useState<Country>('all')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [pendingAction, setPendingAction] = useState<Action | null>(null)

  const toast = useToast()

  const counts = useMemo(() => {
    const out: Record<Tab, number> = { pending: 0, sent: 0, held: 0 }
    for (const e of events) out[e.status] += 1
    return out
  }, [events])

  const displayed = useMemo(() => {
    const list = events.filter(
      (e) => e.status === tab && (country === 'all' || e.country === country),
    )
    return [...list].sort(
      (a, b) =>
        (RANK[b.urgency.level] ?? 0) - (RANK[a.urgency.level] ?? 0) ||
        ageDays(a) - ageDays(b),
    )
  }, [events, tab, country])

  const selected = useMemo(
    () =>
      selectedId === null
        ? null
        : (events.find((e) => e.id === selectedId) ?? null),
    [events, selectedId],
  )

  // Returning to the queue clears a selection that no longer exists in the tab.
  useEffect(() => {
    if (selected && selected.status !== tab) setSelectedId(null)
  }, [selected, tab])

  const applyAction = () => {
    if (!pendingAction || !selected) return
    const action = pendingAction
    const id = selected.id

    setEvents((prev) =>
      prev.map((e) => {
        if (e.id !== id) return e
        if (action === 'send')
          return { ...e, status: 'sent', sentAt: Date.now() }
        if (action === 'hold') return { ...e, status: 'held' }
        return { ...e, status: 'pending' }
      }),
    )

    setPendingAction(null)
    toast.show(ACTION_COPY[action].toast)

    if (action === 'send') setTab('sent')
    if (action === 'restore') setTab('pending')
    if (action === 'hold') setTab('held')
  }

  const selectEvent = (id: number) => setSelectedId(id)

  const queue = (
    <div className="flex-1 min-w-0 border-line lg:border-r">
      <div className="flex flex-wrap gap-2 border-b border-line px-4 py-3">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key)
              setSelectedId(null)
            }}
            aria-pressed={tab === t.key}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
              tab === t.key
                ? 'border-accent bg-accent text-accent-ink'
                : 'border-line hover:bg-surface'
            }`}
          >
            {t.label}{' '}
            <span className={tab === t.key ? 'opacity-80' : 'text-muted'}>
              {counts[t.key]}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 px-4 py-3">
        {COUNTRIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              setCountry(c)
              setSelectedId(null)
            }}
            aria-pressed={country === c}
            className={`rounded-full border px-3.5 py-1 text-sm transition ${
              country === c
                ? 'border-ink bg-ink text-paper'
                : 'border-line text-muted hover:text-ink'
            }`}
          >
            {c === 'all' ? 'All countries' : c}
          </button>
        ))}
      </div>

      <div className="border-t border-line">
        {displayed.length === 0 ? (
          <p className="px-4 py-12 text-center text-muted">
            Nothing needs a decision right now.
          </p>
        ) : (
          displayed.map((e) => {
            const isSel = e.id === selectedId
            return (
              <button
                key={e.id}
                type="button"
                onClick={() => selectEvent(e.id)}
                aria-current={isSel ? 'true' : undefined}
                className={`sev-${e.urgency.level} relative block w-full border-b border-line py-4 pl-7 pr-5 text-left transition ${
                  isSel ? 'bg-surface' : 'hover:bg-surface'
                }`}
              >
                <span
                  className="bar absolute inset-y-0 left-0 w-1"
                  aria-hidden="true"
                />
                <span className="block font-display text-[17px] font-semibold leading-snug">
                  {e.title}
                </span>
                <span className="mt-1 block text-sm text-muted">
                  {e.location}, {e.country}
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <UrgencyScale level={e.urgency.level} />
                  <span className="text-muted">{when(e)}</span>
                </span>
              </button>
            )
          })
        )}
      </div>
    </div>
  )

  const detail = selected && (
    <section className="flex-1 min-w-0 bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 lg:px-6">
        <button
          type="button"
          onClick={() => setSelectedId(null)}
          className="text-sm font-medium underline hover:text-accent"
        >
          ← Back to queue
        </button>
        <span className={`sev-${selected.urgency.level}`}>
          <UrgencyScale level={selected.urgency.level} />
        </span>
      </div>

      <div className="px-4 py-6 lg:px-6">
        <p className="text-sm capitalize text-muted">
          {nice(selected.type)}, {when(selected).toLowerCase()}
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold leading-tight">
          {selected.title}
        </h1>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-y border-line py-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted">Where</dt>
            <dd className="mt-0.5 text-sm font-medium">
              {selected.location}, {selected.country}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Happened</dt>
            <dd className="mt-0.5 text-sm font-medium">{longDate(selected)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Verified</dt>
            <dd className="mt-0.5 text-sm font-medium">
              {Math.round(selected.verification.confidence * 100)}% confidence
            </dd>
          </div>
        </dl>

        <p className="mt-5 max-w-[65ch] text-[17px] leading-relaxed">
          {selected.summary}
        </p>

        <h2 className="mt-8 font-display text-lg font-bold">Verification</h2>
        <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-muted">
          {selected.verification.reasoning}
        </p>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {selected.sources.map((s) => (
            <li
              key={s.domain}
              className="flex justify-between gap-4 py-2.5 text-sm"
            >
              <span className="font-medium">{s.domain}</span>
              <span className="text-right text-muted">{s.title}</span>
            </li>
          ))}
        </ul>

        <h2 className="mt-8 font-display text-lg font-bold">
          The email citizens will get
        </h2>
        <div className="mt-3 overflow-hidden rounded-lg border border-line bg-white text-[#1b242a] shadow-sm">
          <div className="flex gap-2 border-b border-[#e3e7e5] px-4 py-2.5 text-sm">
            <span className="text-[#6a7880]">Subject</span>
            <span className="font-semibold">
              [{LABEL[selected.urgency.level]}] {selected.title}
            </span>
          </div>
          <div className="px-4 py-5 sm:px-6">
            <span
              className={`sev-${selected.urgency.level} mb-4 block h-1.5 w-14`}
              style={{ background: 'var(--c)' }}
              aria-hidden="true"
            />
            <p className="font-display text-xl font-bold leading-snug">
              {selected.title}
            </p>
            <p className="mt-1 text-sm text-[#6a7880]">
              {LABEL[selected.urgency.level]} urgency. {selected.location},{' '}
              {selected.country}. {longDate(selected)}.
            </p>
            <p className="mt-3 text-[15px] leading-relaxed">
              {selected.summary}
            </p>
            <p className="mt-4 text-sm text-[#6a7880]">
              Reported by {selected.sources.map((s) => s.domain).join(', ')}
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap gap-3 border-t border-line pt-6">
          {selected.status !== 'sent' && (
            <button
              type="button"
              onClick={() => setPendingAction('send')}
              className="rounded bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition hover:opacity-90"
            >
              Send to subscribers
            </button>
          )}
          {selected.status === 'pending' && (
            <button
              type="button"
              onClick={() => setPendingAction('hold')}
              className="rounded border border-line px-5 py-2.5 text-sm font-medium transition hover:bg-paper"
            >
              Hold back
            </button>
          )}
          {selected.status === 'held' && (
            <button
              type="button"
              onClick={() => setPendingAction('restore')}
              className="rounded border border-line px-5 py-2.5 text-sm font-medium transition hover:bg-paper"
            >
              Restore to queue
            </button>
          )}
          {selected.status === 'sent' && (
            <p className="text-sm text-muted">
              {selected.sentAt
                ? `Sent ${new Date(selected.sentAt).toLocaleString(undefined, {
                    day: 'numeric',
                    month: 'long',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : 'Sent to subscribers'}
            </p>
          )}
        </div>
      </div>
    </section>
  )

  return (
    <>
      <AppHeader
        label="Admin"
        links={[
          { to: '/', label: 'Home' },
          { to: '/citizen', label: 'Citizen' },
          { to: '/admin/login', label: 'Sign out', onClick: signOut },
        ]}
      />

      <main className="mx-auto max-w-7xl px-0 py-6 lg:px-6">
        <div className="overflow-hidden rounded-lg border border-line bg-paper">
          <div className="flex flex-col lg:flex-row">
            <div
              className={selected ? 'hidden lg:flex lg:w-1/2' : 'flex w-full'}
            >
              {queue}
            </div>
            {selected && <div className="flex w-full lg:w-1/2">{detail}</div>}
          </div>
        </div>
      </main>

      <ConfirmModal
        open={pendingAction !== null}
        title={pendingAction ? ACTION_COPY[pendingAction].title : ''}
        body={pendingAction ? ACTION_COPY[pendingAction].body : ''}
        okLabel={pendingAction ? ACTION_COPY[pendingAction].ok : 'OK'}
        onConfirm={applyAction}
        onClose={() => setPendingAction(null)}
      />

      <Toast visible={toast.visible} msg={toast.msg} />
    </>
  )
}
