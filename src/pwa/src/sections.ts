import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { kinds, type Kind } from './query.ts'
import { paths } from './routes.ts'

type View = { search: string, top: number }
const views = new Map<Kind, View>()
const positions = new Map<string, number>()
const prefix = 'dainynas:section:'

function read(kind: Kind): View {
  const cached = views.get(kind)
  if (cached) return cached
  let view: View = { search: '', top: 0 }
  try {
    const saved = JSON.parse(sessionStorage.getItem(prefix + kind) ?? 'null')
    if (typeof saved?.search === 'string' && (!saved.search || saved.search.startsWith('?'))
      && Number.isFinite(saved.top) && saved.top >= 0) view = saved
  } catch {
    // A blocked or malformed session should still allow local browsing.
  }
  views.set(kind, view)
  return view
}

function remember(kind: Kind, view: View) {
  const previous = views.get(kind)
  if (previous?.search === view.search && previous.top === view.top) return
  views.set(kind, view)
  try {
    sessionStorage.setItem(prefix + kind, JSON.stringify(view))
  } catch {
    // The in-memory view survives navigation until this tab is reloaded.
  }
}

export function sectionUrl(kind: Kind, current?: { pathname: string, search: string }) {
  const path = paths[kind]
  return path + (current?.pathname === path ? current.search : read(kind).search)
}

// Only a bare initial list URL inherits a previous search. During navigation
// an empty query is meaningful, including after clearing a search or going Back.
export function restoreInitialSection() {
  history.scrollRestoration = 'manual'
  if (location.search) return
  const kind = kinds.find(k => paths[k] === location.pathname)
  if (kind && read(kind).search) history.replaceState(history.state, '', sectionUrl(kind) + location.hash)
}

export function useSectionHistory(renderedKey?: string) {
  const { pathname, search, key } = useLocation()
  const action = useNavigationType()
  const lastKey = useRef(key)
  useLayoutEffect(() => {
    // Typing replaces the current entry. Only keep positions we can revisit.
    if (action === 'REPLACE' && lastKey.current !== key) positions.delete(lastKey.current)
    lastKey.current = key
    const kind = kinds.find(k => paths[k] === pathname)
    if (!kind) {
      if (renderedKey === key) window.scrollTo(0, 0)
      return
    }

    // History entries can refer to older searches in the same section.
    const previous = read(kind)
    const top = positions.get(key) ?? (previous.search === search ? previous.top : 0)
    remember(kind, { search, top })
    // The old rows remain mounted while the worker computes the new page.
    if (renderedKey !== key) return
    window.scrollTo(0, top)
    const save = () => {
      const top = Math.max(0, window.scrollY)
      positions.set(key, top)
      remember(kind, { search, top })
    }
    window.addEventListener('pagehide', save)
    return () => {
      save()
      window.removeEventListener('pagehide', save)
    }
  }, [pathname, search, key, renderedKey, action])
}
