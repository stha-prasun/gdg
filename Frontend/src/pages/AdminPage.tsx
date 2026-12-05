import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppHeader } from '../components/AppHeader'
import { ConfirmModal } from '../components/ConfirmModal'
import { Toast } from '../components/Toast'
import { UrgencyScale } from '../components/UrgencyScale'
import { useAdminDisasterStream } from '../hooks/useAdminDisasterStream'
import { useToast } from '../hooks/useToast'
import { ageDays, LABEL, longDate, nice, RANK, when } from '../lib/format'
import type { UiStatus } from '../lib/types'
import { useAppDispatch, useAppSelector } from '../store/hooks'
import { clearAuth, logoutAdmin } from '../store/slices/authSlice'
import {
  clearDecisionError,
  clearPipelineError,
  decideDisaster,
  fetchAdminDisasters,
  runDisasterPipeline,
  selectAdminDisasters,
  selectAdminError,
  selectAdminStatus,
  selectDecisionError,
  selectDecisionStatus,
  selectPipelineError,
  selectPipelineStatus,
  selectPipelineSummary,
} from '../store/slices/disastersSlice'

type Tab = UiStatus
type Country = 'all' | 'Nepal' | 'India' | 'China'
type Action = 'send' | 'hold' | 'restore'

const TABS: { key: Tab; label: string }[] = [
  { key: 'pending', label: 'Awaiting decision' },
  { key: 'sent', label: 'Sent' },
  { key: 'held', label: 'Held back' },
]

const COUNTRIES: Country[] = ['all', 'Nepal', 'India', 'China']

const DECISION: Record<Action, 'APPROVE' | 'HOLD' | 'RESTORE'> = {
  send: 'APPROVE',
  hold: 'HOLD',
  restore: 'RESTORE',
}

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
  const dispatch = useAppDispatch()
  const events = useAppSelector(selectAdminDisasters)
  const adminStatus = useAppSelector(selectAdminStatus)
  const loadError = useAppSelector(selectAdminError)
  const decisionStatus = useAppSelector(selectDecisionStatus)
  const actionError = useAppSelector(selectDecisionError)
  const pipelineStatus = useAppSelector(selectPipelineStatus)
  const pipelineError = useAppSelector(selectPipelineError)
  const pipelineSummary = useAppSelector(selectPipelineSummary)
  const streamStatus = useAdminDisasterStream()
  const [tab, setTab] = useState<Tab>('pending')
  const [country, setCountry] = useState<Country>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<Action | null>(null)

  const toast = useToast()
  const loading = adminStatus === 'idle' || adminStatus === 'loading'
  const busy = decisionStatus === 'loading'
  const pipelineRunning = pipelineStatus === 'loading'

  const loadEvents = useCallback(() => {
    void dispatch(fetchAdminDisasters())
  }, [dispatch])

  useEffect(() => {
    loadEvents()
  }, [loadEvents])

  const counts = useMemo(() => {
    const out: Record<Tab, number> = { pending: 0, sent: 0, held: 0 }
    for (const event of events) out[event.status] += 1
    return out
  }, [events])

  const displayed = useMemo(() => {
    const list = events.filter(
      (event) =>
        event.status === tab &&
        (country === 'all' || event.country === country),
    )

    return [...list].sort(
      (a, b) =>
        (RANK[b.urgency.level] ?? 0) - (RANK[a.urgency.level] ?? 0) ||
        (ageDays(a) ?? Number.MAX_SAFE_INTEGER) -
          (ageDays(b) ?? Number.MAX_SAFE_INTEGER),
    )
  }, [country, events, tab])

  const selected = useMemo(
    () =>
      selectedId === null
        ? null
        : (events.find((event) => event.id === selectedId) ?? null),
    [events, selectedId],
  )

  useEffect(() => {
    if (selected && selected.status !== tab) setSelectedId(null)
  }, [selected, tab])

  const applyAction = async () => {
    if (!pendingAction || !selected || busy) return

    const action = pendingAction
    const id = selected.id

    dispatch(clearDecisionError())

    try {
      await dispatch(
        decideDisaster({ id, decision: DECISION[action] }),
      ).unwrap()

      setPendingAction(null)
      toast.show(ACTION_COPY[action].toast)

      if (action === 'send') setTab('sent')
      if (action === 'restore') setTab('pending')
      if (action === 'hold') setTab('held')
    } catch {
      setPendingAction(null)
    }
  }

  const runScan = async () => {
    if (pipelineRunning) return

    dispatch(clearPipelineError())

    try {
      await dispatch(runDisasterPipeline()).unwrap()
      toast.show('Disaster search queued')
    } catch {
      return
    }
  }

  const selectEvent = (id: string) => setSelectedId(id)

  const queue = (
    <div className="flex-1 min-w-0 border-line lg:border-r">
      <div className="flex flex-wrap gap-2 border-b border-line px-4 py-3">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              setTab(item.key)
              setSelectedId(null)
            }}
            aria-pressed={tab === item.key}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
              tab === item.key
                ? 'border-accent bg-accent text-accent-ink'
                : 'border-line hover:bg-surface'
            }`}
          >
            {item.label}{' '}
            <span className={tab === item.key ? 'opacity-80' : 'text-muted'}>
              {counts[item.key]}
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
        {loading ? (
          <p className="px-4 py-12 text-center text-muted" role="status">
            Loading the review queue…
          </p>
        ) : loadError ? (
          <div className="px-4 py-12 text-center">
            <p className="text-muted">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadEvents()}
              className="mt-4 rounded bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:opacity-90"
            >
              Try again
            </button>
          </div>
        ) : displayed.length === 0 ? (
          <p className="px-4 py-12 text-center text-muted">
            Nothing needs a decision right now.
          </p>
        ) : (
          displayed.map((event) => {
            const isSelected = event.id === selectedId
            return (
              <button
                key={event.id}
                type="button"
                onClick={() => selectEvent(event.id)}
                aria-current={isSelected ? 'true' : undefined}
                className={`sev-${event.urgency.level} relative block w-full border-b border-line py-4 pl-7 pr-5 text-left transition ${
                  isSelected ? 'bg-surface' : 'hover:bg-surface'
                }`}
              >
                <span
                  className="bar absolute inset-y-0 left-0 w-1"
                  aria-hidden="true"
                />
                <span className="block font-display text-[17px] font-semibold leading-snug">
                  {event.title}
                </span>
                <span className="mt-1 block text-sm text-muted">
                  {event.location}, {event.country}
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <UrgencyScale level={event.urgency.level} />
                  <span className="text-muted">{when(event)}</span>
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
              {selected.verification
                ? `${Math.round(selected.verification.confidence * 100)}% confidence`
                : 'Not reported'}
            </dd>
          </div>
        </dl>

        <p className="mt-5 max-w-[65ch] text-[17px] leading-relaxed">
          {selected.summary}
        </p>

        <h2 className="mt-8 font-display text-lg font-bold">Verification</h2>
        {selected.verification ? (
          <>
            <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-muted">
              {selected.verification.reasoning}
            </p>
            <p className="mt-2 text-sm font-medium text-accent">
              {Math.round(selected.verification.confidence * 100)}% confidence
            </p>
          </>
        ) : (
          <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-muted">
            Verification details are not available for this update.
          </p>
        )}
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {selected.sources.map((source, index) => (
            <li
              key={source.url ?? `${source.domain}-${index}`}
              className="flex justify-between gap-4 py-2.5 text-sm"
            >
              <span className="font-medium">{source.domain}</span>
              <span className="text-right text-muted">{source.title}</span>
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
              Reported by{' '}
              {selected.sources.map((source) => source.domain).join(', ')}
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
          { to: '/', label: 'Citizen' },
          {
            to: '/admin/login',
            label: 'Sign out',
            onClick: () => {
              dispatch(clearAuth())
              void dispatch(logoutAdmin())
            },
          },
        ]}
      />

      <main className="mx-auto max-w-7xl px-0 py-6 lg:px-6">
        {actionError && (
          <p
            className="mb-4 rounded-lg border border-line bg-surface px-4 py-3 text-sm font-medium text-red-600"
            role="alert"
          >
            {actionError}
          </p>
        )}

        <div className="mb-4 flex flex-col gap-3 rounded-lg border border-line bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-sm font-bold">Disaster search</p>
            <p className="mt-0.5 text-xs text-muted">
              Run the discovery pipeline now instead of waiting for the next
              scheduled scan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-medium text-muted"
              role="status"
              aria-live="polite"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  streamStatus === 'live' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
                aria-hidden="true"
              />
              {streamStatus === 'live'
                ? 'Live updates'
                : streamStatus === 'connecting'
                  ? 'Connecting…'
                  : 'Reconnecting…'}
            </span>
            <button
              type="button"
              onClick={loadEvents}
              disabled={loading}
              className="rounded border border-line px-4 py-2 text-sm font-medium transition hover:bg-paper disabled:cursor-not-allowed disabled:opacity-60"
            >
              Refresh queue
            </button>
            <button
              type="button"
              onClick={() => void runScan()}
              disabled={pipelineRunning}
              className="rounded bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pipelineRunning ? 'Starting search…' : 'Search now'}
            </button>
          </div>
        </div>

        {pipelineStatus === 'succeeded' && (
          <p
            className="mb-4 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-muted"
            role="status"
          >
            {pipelineSummary
              ? `Search finished. ${pipelineSummary.inserted} new ${
                  pipelineSummary.inserted === 1 ? 'event' : 'events'
                } added.`
              : 'Search queued. New events will appear automatically.'}
          </p>
        )}

        {pipelineError && (
          <p
            className="mb-4 rounded-lg border border-line bg-surface px-4 py-3 text-sm font-medium text-red-600"
            role="alert"
          >
            {pipelineError}
          </p>
        )}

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
        okLabel={
          busy
            ? 'Working…'
            : pendingAction
              ? ACTION_COPY[pendingAction].ok
              : 'OK'
        }
        okDisabled={busy}
        onConfirm={applyAction}
        onClose={() => {
          if (!busy) setPendingAction(null)
        }}
      />

      <Toast visible={toast.visible} msg={toast.msg} />
    </>
  )
}
