import { useEffect } from 'react'
import { Icon } from './Icon'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastState {
  id: number
  message: string
  tone: ToastTone
}

interface ToastProps {
  toast: ToastState | null
  onDismiss: () => void
}

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(onDismiss, 4600)
    return () => window.clearTimeout(timer)
  }, [toast, onDismiss])

  if (!toast) return null

  return (
    <div className={`toast toast-${toast.tone}`} role="status" aria-live="polite">
      <span className="toast-icon">
        <Icon
          name={toast.tone === 'success' ? 'check' : toast.tone === 'error' ? 'warning' : 'info'}
          size={15}
        />
      </span>
      <span>{toast.message}</span>
      <button type="button" className="icon-button tiny" onClick={onDismiss} aria-label="Dismiss">
        <Icon name="close" size={13} />
      </button>
    </div>
  )
}
