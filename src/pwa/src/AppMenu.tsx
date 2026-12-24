import { memo, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Menu, X } from 'lucide-react'
import type { useCatalog } from './client.ts'
import { CatalogRefresh } from './CatalogRefresh.tsx'
import { useToast } from './Toast.tsx'
import { AccountMenu } from './AuthProvider.tsx'

type Connection = ReturnType<typeof useCatalog>
const narrow = matchMedia('(max-width: 660px)')

function Drawer({ children }: { children: ReactNode }) {
  const id = useId()
  const { setModalOpen } = useToast()
  const dialog = useRef<HTMLDialogElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const panel = dialog.current!
    const scroller = track.current!
    const content = sheet.current!
    // Ignore the initial closed snap point until the sheet starts sliding in.
    let entered = false
    const threshold = 1 / window.innerWidth
    const observer = new IntersectionObserver(entries => {
      if (!panel.open) return
      if (entries.at(-1)!.intersectionRatio >= threshold) entered = true
      else if (entered) {
        entered = false
        panel.close()
      }
    }, { root: panel, threshold })
    observer.observe(content)

    const root = document.documentElement
    function syncOffset() {
      const width = scroller.scrollWidth - scroller.clientWidth
      if (width) root.style.setProperty('--drawer-progress', String(1 - scroller.scrollLeft / width))
    }
    if (!CSS.supports('animation-timeline: scroll()') || !CSS.supports('timeline-scope: --drawer')) {
      scroller.addEventListener('scroll', syncOffset)
    }
    return () => {
      observer.disconnect()
      scroller.removeEventListener('scroll', syncOffset)
      root.style.removeProperty('--drawer-progress')
    }
  }, [])

  function show() {
    const scroller = track.current!
    dialog.current!.showModal()
    setModalOpen(true)
    closeButton.current!.focus({ preventScroll: true })
    setOpen(true)
    scroller.scrollTo({ left: scroller.scrollWidth, behavior: 'instant' })
    scroller.scrollTo({ left: 0 })
  }

  function dismiss() {
    const scroller = track.current!
    // With instant scrolling Escape can arrive before the first intersection callback.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches ||
      scroller.scrollLeft >= scroller.scrollWidth - scroller.clientWidth) dialog.current!.close()
    else scroller.scrollTo({ left: scroller.scrollWidth })
  }

  return <>
    <button className="menu-toggle" aria-label="Meniu" aria-controls={id} aria-expanded={open} onClick={show}>
      <Menu aria-hidden="true"/>
    </button>
    <dialog ref={dialog} id={id} className="drawer" aria-label="Meniu" onClose={() => {
      setOpen(false)
      setModalOpen(false)
    }}
      onCancel={event => {
        if (event.cancelable) {
          event.preventDefault()
          dismiss()
        }
      }}>
      <div className="drawer-track" ref={track} onClick={e => { if (e.target === e.currentTarget) dismiss() }}>
        <div className="drawer-sheet" ref={sheet}>
          <div className="flex items-center justify-between gap-1">
            <h2>Meniu</h2>
            <button ref={closeButton} className="menu-close" aria-label="Uždaryti meniu" onClick={dismiss}>
              <X size={21} aria-hidden="true"/>
            </button>
          </div>
          {children}
        </div>
      </div>
    </dialog>
  </>
}

export const AppMenu = memo(function AppMenu(connection: Connection) {
  const id = useId()
  const { setModalOpen } = useToast()
  const fallback = useRef<HTMLDialogElement>(null)
  const [mobile, setMobile] = useState(narrow.matches)
  useEffect(() => {
    const resize = () => {
      setModalOpen(false)
      setMobile(narrow.matches)
    }
    narrow.addEventListener('change', resize)
    return () => narrow.removeEventListener('change', resize)
  }, [setModalOpen])

  const content = <><CatalogRefresh {...connection}/><AccountMenu/></>
  if (mobile) return <Drawer>{content}</Drawer>
  if (!('popover' in HTMLElement.prototype)) return <>
    <button className="menu-toggle" aria-label="Meniu" aria-haspopup="dialog" aria-controls={id}
      onClick={() => { fallback.current!.showModal(); setModalOpen(true) }}>
      <Menu aria-hidden="true"/>
    </button>
    <dialog ref={fallback} className="menu-popup" id={id} aria-label="Meniu" onClose={() => setModalOpen(false)}
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close() }}>
      <div className="flex items-center justify-between">
        <h2>Meniu</h2>
        <button className="menu-close" aria-label="Uždaryti meniu" onClick={() => fallback.current!.close()}>
          <X size={21} aria-hidden="true"/>
        </button>
      </div>
      {content}
    </dialog>
  </>
  return <>
    <button className="menu-toggle" aria-label="Meniu" popoverTarget={id}>
      <Menu aria-hidden="true"/>
    </button>
    <div className="menu-popup" id={id} popover="auto">{content}</div>
  </>
})
