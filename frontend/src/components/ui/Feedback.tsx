import type { FeedbackMessage } from '../../hooks/useFeedback'

export const Feedback = ({ message }: { message: FeedbackMessage | null }) =>
  message && (
    <div
      role="status"
      className={`rounded-xl border px-4 py-3 text-sm ${
        message.type === 'success' ? 'border-brand-200 bg-white text-brand-900' : 'border-red-200 bg-red-50 text-red-700'
      }`}
    >
      {message.text}
    </div>
  )
