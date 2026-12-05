import { useCallback, useEffect, useRef, useState } from 'react'

const TOAST_MS = 2600

export const useToast = () => {
  const [visible, setVisible] = useState(false)
  const [msg, setMsg] = useState('')
  const timer = useRef<number | null>(null)

  const clear = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }, [])

  const show = useCallback(
    (m: string) => {
      setMsg(m)
      setVisible(true)
      clear()
      timer.current = window.setTimeout(() => {
        setVisible(false)
        timer.current = null
      }, TOAST_MS)
    },
    [clear],
  )

  const hide = useCallback(() => {
    clear()
    setVisible(false)
  }, [clear])

  useEffect(() => clear, [clear])

  return { visible, msg, show, hide }
}
