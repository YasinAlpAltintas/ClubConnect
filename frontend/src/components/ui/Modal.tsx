import { type ReactNode, useEffect, useRef } from 'react'
import { cn } from './cn'

export type ModalSize = 'sm' | 'md' | 'lg'

export interface ModalProps {
  /** Called on Escape (and on backdrop click when closeOnBackdropClick is set). */
  onClose?: () => void
  /** id of the element that names the dialog, usually its heading. */
  labelledBy?: string
  size?: ModalSize
  closeOnBackdropClick?: boolean
  /** Placed on the dialog element (the full-screen backdrop). */
  'data-testid'?: string
  panelClassName?: string
  children: ReactNode
}

const SIZES: Record<ModalSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
}

/**
 * Accessible modal dialog: glass panel over a dimmed backdrop.
 * Render it conditionally (`{open && <Modal …/>}`); it moves focus into the panel
 * when opened, closes on Escape, and returns focus to the previous element when closed.
 */
export default function Modal({
  onClose,
  labelledBy,
  size = 'md',
  closeOnBackdropClick = false,
  'data-testid': testId,
  panelClassName,
  children,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    // Keep focus on an autoFocus field inside the panel; otherwise focus the panel itself.
    if (panel && !panel.contains(document.activeElement)) {
      panel.focus()
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && onCloseRef.current) {
        event.stopPropagation()
        onCloseRef.current()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus()
      }
    }
  }, [])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      data-testid={testId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-aurora-scrim/60 p-4 backdrop-blur-xs animate-fade-in"
      onMouseDown={(event) => {
        if (closeOnBackdropClick && event.target === event.currentTarget) {
          onClose?.()
        }
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          'glass-surface animate-pop-in max-h-[calc(100vh-2rem)] w-full overflow-y-auto rounded-2xl p-6 shadow-aurora-3 ring-1 ring-aurora-border outline-none',
          SIZES[size],
          panelClassName,
        )}
      >
        {children}
      </div>
    </div>
  )
}
