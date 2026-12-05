export interface ToastProps {
  visible: boolean
  msg: string
}

export const Toast = ({ visible, msg }: ToastProps) => {
  if (!visible) return null

  return (
    <div
      className="pop fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded bg-ink px-4 py-2.5 text-sm font-medium text-paper shadow-lg"
      role="status"
      aria-live="polite"
    >
      {msg}
    </div>
  )
}
