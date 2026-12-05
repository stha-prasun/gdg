import { useEffect, useRef } from 'react'

export interface ConfirmModalProps {
  open: boolean
  title: string
  body: string
  okLabel?: string
  okDisabled?: boolean
  onConfirm: () => void
  onClose?: () => void
}

export const ConfirmModal = ({
  open,
  title,
  body,
  okLabel = 'OK',
  okDisabled = false,
  onConfirm,
  onClose,
}: ConfirmModalProps) => {
  const okRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return

    okRef.current?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose?.()
      }
    }

    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close dialog"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="pop relative w-full max-w-md rounded-lg bg-surface p-6 shadow-xl"
      >
        <h2 id="confirm-title" className="font-display text-xl font-bold">
          {title}
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{body}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            className="rounded px-4 py-2 text-sm font-medium hover:bg-paper"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            ref={okRef}
            type="button"
            disabled={okDisabled}
            className="rounded bg-accent px-4 py-2 text-sm font-semibold text-accent-ink disabled:cursor-not-allowed disabled:opacity-60"
            onClick={onConfirm}
          >
            {okLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
