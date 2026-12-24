import { useEffect, useId, useRef, useState } from 'react'
import { CheckCheck, CloudOff, RefreshCw, WifiOff } from 'lucide-react'
import { refresh, type useCatalog } from './client.ts'

const popovers = 'popover' in HTMLElement.prototype
if (!('interestForElement' in HTMLButtonElement.prototype)) void import('interestfor')

function show(tip: HTMLElement) {
  if (popovers) {
    if (!tip.matches(':popover-open')) tip.showPopover()
  } else tip.hidden = false
}

function hide(tip: HTMLElement) {
  if (popovers) tip.hidePopover()
  else tip.hidden = true
}

export function CatalogRefresh({ sync, online, shell, crashed }: ReturnType<typeof useCatalog>) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const tooltip = useRef<HTMLDivElement>(null)
  const hold = useRef<number | undefined>(undefined)
  const gesture = useRef<'tap' | 'held' | null>(null)
  const alreadyVisible = useRef(false)
  const [feedback, setFeedback] = useState(false)
  const busy = !crashed && sync.phase !== 'ready' && sync.phase !== 'failed'
  const checked = sync.checked && new Date(sync.checked)
  const message = crashed ? 'Katalogo klaida'
    : !online ? 'Be interneto'
    : !busy && sync.failure === 'storage' ? 'Nepavyko išsaugoti'
    : sync.phase === 'failed' ? 'Atnaujinti nepavyko'
    : sync.phase === 'downloading' ? 'Atsiunčiamas katalogas…'
    : busy ? 'Tikrinamas katalogas…'
    : sync.saved && shell ? 'Pasiekiama be interneto' : 'Pasiekiama tik dabar'
  const StatusIcon = !online ? WifiOff : busy ? RefreshCw
    : crashed || !sync.saved || sync.phase === 'failed' ? CloudOff : CheckCheck

  useEffect(() => {
    const tip = tooltip.current!
    const trigger = button.current!
    const menu = trigger.closest('dialog, [popover]')!
    function dismiss() {
      window.clearTimeout(hold.current)
      setFeedback(false)
      hide(tip)
    }
    function onMenuToggle(event: Event) {
      if ((event as ToggleEvent).newState === 'closed') dismiss()
    }
    // A dialog can close while a touch hint is still in the top layer.
    menu.addEventListener('close', dismiss)
    menu.addEventListener('beforetoggle', onMenuToggle)
    function reveal(event: Event) {
      // Touch has its own hold timer. A second, browser-controlled hint can
      // otherwise disappear on release before the status can be read.
      if (gesture.current) event.preventDefault()
      else if (!popovers) show(tip)
    }
    tip.addEventListener('interest', reveal)
    if (!popovers) tip.addEventListener('loseinterest', dismiss)
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !(popovers ? tip.matches(':popover-open') : !tip.hidden)) return
      event.preventDefault()
      dismiss()
    }
    document.addEventListener('keydown', escape, true)
    return () => {
      window.clearTimeout(hold.current)
      menu.removeEventListener('close', dismiss)
      menu.removeEventListener('beforetoggle', onMenuToggle)
      tip.removeEventListener('interest', reveal)
      tip.removeEventListener('loseinterest', dismiss)
      document.removeEventListener('keydown', escape, true)
    }
  }, [])

  // Keep tap feedback through the download, then allow time to read the result.
  useEffect(() => {
    if (!feedback || busy) return
    const timeout = window.setTimeout(() => {
      hide(tooltip.current!)
      setFeedback(false)
    }, 3000)
    return () => window.clearTimeout(timeout)
  }, [busy, feedback])

  return <>
    <button ref={button} className="refresh" type="button" {...{ interestfor: id }}
      aria-describedby={id} aria-busy={busy} aria-disabled={busy}
      onPointerDown={event => {
        window.clearTimeout(hold.current)
        gesture.current = null
        if (event.pointerType !== 'touch' || !event.isPrimary) return
        alreadyVisible.current = popovers ? tooltip.current!.matches(':popover-open') : !tooltip.current!.hidden
        gesture.current = 'tap'
        hold.current = window.setTimeout(() => {
          gesture.current = 'held'
          setFeedback(false)
          show(tooltip.current!)
        }, 500)
      }}
      onPointerUp={() => {
        window.clearTimeout(hold.current)
        // Native interest can reveal the hint before our fallback hold timer.
        const tip = tooltip.current!
        if (gesture.current === 'tap' && !alreadyVisible.current
          && (popovers ? tip.matches(':popover-open') : !tip.hidden)) gesture.current = 'held'
      }}
      onPointerCancel={() => { window.clearTimeout(hold.current); gesture.current = null }}
      onContextMenu={event => { if (gesture.current) event.preventDefault() }}
      onClick={event => {
        const touch = event.detail > 0 && gesture.current
        gesture.current = null
        if (touch === 'held') return
        if (touch) {
          show(tooltip.current!)
          setFeedback(true)
        }
        if (busy) return
        if (crashed) location.reload()
        else refresh()
      }}>
      <RefreshCw size={18} aria-hidden="true"/>Atnaujinti katalogą
    </button>
    <div ref={tooltip} id={id} className="sync" role="tooltip"
      popover={popovers ? 'hint' : undefined} hidden={!popovers}
      onToggle={event => { if (event.newState === 'closed') setFeedback(false) }}>
      <div className="flex items-center gap-2">
        <StatusIcon size={18} aria-hidden="true"/>{message}
      </div>
      {checked && <small>Tikrinta <time dateTime={checked.toISOString()}>
        {checked.toLocaleDateString('lt-LT')} {checked.toLocaleTimeString('lt-LT', { timeStyle: 'short' })}
      </time></small>}
    </div>
  </>
}
