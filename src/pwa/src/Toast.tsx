import {
  createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode,
} from 'react'
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'

const icons = { error: CircleAlert, warning: TriangleAlert, success: CircleCheck, info: Info }
type Kind = keyof typeof icons
type Message = {
  title: string
  message?: string
  action?: { label: string, onClick: () => void, busy?: boolean }
}
type Options = Message & { id: string, duration?: number }
type Notice = Options & { kind: Kind }
type ToastApi = Record<Kind, (options: Options) => void> & {
  dismiss: (id: string) => void
  setModalOpen: (open: boolean) => void
}

const ToastContext = createContext<ToastApi | null>(null)

export function useToast() {
  const toast = useContext(ToastContext)
  if (!toast) throw new Error('useToast requires ToastProvider')
  return toast
}

export function MessageCard({ kind, title, message, action, close }: Message & {
  kind: Kind
  close?: ReactNode
}) {
  const Icon = icons[kind]
  const Title = close ? 'h2' : 'h1'
  return <div className={'message-card ' + kind}>
    <Icon size={21} aria-hidden="true"/>
    <Title>{title}</Title>
    {close}
    {message && <p>{message}</p>}
    {action && <button className="message-action" type="button" aria-disabled={action.busy}
      onClick={action.busy ? undefined : action.onClick}>
      {action.busy ? 'Bandoma dar kartą…' : action.label}
    </button>}
  </div>
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Notice[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const live = useRef<HTMLDivElement>(null)
  const current = queue[0]
  const api = useMemo<ToastApi>(() => {
    const notify = (kind: Kind) => (options: Options) => {
      const notice = { ...options, kind }
      setQueue(items => items.some(item => item.id === notice.id)
        ? items.map(item => item.id === notice.id ? notice : item)
        : [...items, notice])
    }
    return {
      error: notify('error'), warning: notify('warning'), info: notify('info'), success: notify('success'),
      dismiss: id => setQueue(items => items.some(item => item.id === id)
        ? items.filter(item => item.id !== id) : items),
      setModalOpen,
    }
  }, [])

  const announcement = !modalOpen && current && !current.action?.busy
    ? [current.title, current.message, current.action && 'Galimi veiksmai.'].filter(Boolean).join(' ')
    : ''
  useEffect(() => {
    if (!announcement) return
    if ('ariaNotify' in document && typeof document.ariaNotify === 'function') {
      document.ariaNotify(announcement)
    } else {
      const region = live.current!
      region.textContent = announcement
      return () => { region.textContent = '' }
    }
  }, [announcement, current?.id])

  return <ToastContext.Provider value={api}>
    {children}
    <section aria-label="Pranešimai">
      <div className="sr-only" aria-live="polite" aria-atomic="true" ref={live}/>
      {current && <Toast notice={current} suspended={modalOpen}/>}
    </section>
  </ToastContext.Provider>
}

function Toast({ notice, suspended }: { notice: Notice, suspended: boolean }) {
  const { dismiss } = useToast()
  const id = useId()
  const card = useRef<HTMLDivElement>(null)
  const previous = useRef<HTMLElement | null>(null)
  const exit = useRef<Animation | null>(null)
  const remaining = useRef<number | undefined>(undefined)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = suspended || hovered || focused
  const native = 'popover' in HTMLElement.prototype

  // Keep the same close button focused when advancing to the next message.
  useEffect(() => {
    remaining.current = notice.duration
    return () => {
      exit.current?.cancel()
      exit.current = null
    }
  }, [notice.id, notice.duration])

  const close = useCallback(() => {
    if (exit.current) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      dismiss(notice.id)
      return
    }
    const animation = card.current!.animate(
      [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(8px)' }],
      { duration: 120, easing: 'ease-in', fill: 'forwards' },
    )
    exit.current = animation
    animation.onfinish = () => dismiss(notice.id)
  }, [dismiss, notice.id])

  useLayoutEffect(() => {
    if (suspended) return
    const node = card.current!
    if (native) node.showPopover()
    return () => {
      if (node.contains(document.activeElement)) {
        const target = previous.current
        const destination = target?.isConnected && target.getClientRects().length
          ? target : document.querySelector<HTMLElement>('main')
        destination?.focus({ preventScroll: true })
      }
      if (native && node.matches(':popover-open')) node.hidePopover()
    }
  }, [native, suspended])

  useEffect(() => {
    if (paused || remaining.current === undefined) return
    const start = performance.now()
    const duration = remaining.current
    const timer = window.setTimeout(close, duration)
    return () => {
      window.clearTimeout(timer)
      remaining.current = Math.max(0, duration - (performance.now() - start))
    }
  }, [close, paused, notice.duration])

  return <div id={id} ref={card} className="toast" popover={native ? 'manual' : undefined} hidden={suspended}
    onPointerEnter={e => { if (e.pointerType !== 'touch') setHovered(true) }}
    onPointerLeave={() => setHovered(false)}
    onFocus={e => {
      if (e.relatedTarget instanceof HTMLElement && !e.currentTarget.contains(e.relatedTarget)) {
        previous.current = e.relatedTarget
      }
      setFocused(true)
    }}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false) }}>
    <MessageCard {...notice} close={
      <button className="message-close" type="button" aria-label="Užverti pranešimą"
        popoverTarget={native ? id : undefined} popoverTargetAction={native ? 'hide' : undefined}
        onClick={event => { event.preventDefault(); close() }}>
        <X size={19} aria-hidden="true"/>
      </button>
    }/>
  </div>
}
