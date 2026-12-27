import { useCallback, useRef, useState } from 'react'

export type FeedbackMessage = { text: string; type: 'success' | 'error' }

/** Aviso que some sozinho; um aviso novo dura o tempo dele. */
export const useFeedback = () => {
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null)
  const timer = useRef<number>(undefined)

  const showMessage = useCallback((text: string, type: FeedbackMessage['type'] = 'success') => {
    setFeedback({ text, type })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setFeedback(null), 4000)
  }, [])

  return { feedback, showMessage }
}
