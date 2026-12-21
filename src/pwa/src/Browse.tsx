import { useEffect, useState, ViewTransition } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowDownUp, ChevronLeft, ChevronRight } from 'lucide-react'
import { names, type Kind } from './query.ts'
import type { Results } from './search.ts'
import { SearchBox } from './SearchBox.tsx'
import { Rows } from './Rows.tsx'
import { catalogUrl, paths } from './routes.ts'
import { CatalogTabs } from './CatalogTabs.tsx'

export function Browse({ kind, results, back }: { kind: Kind, results: Results, back: string }) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const sort = params.get('sort')
  const { total: count, page, pages, rows } = results
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    document.title = names[kind] + ' · Dainynas'
  }, [kind])
  useEffect(() => {
    const timeout = setTimeout(() => setAnnouncement('Rezultatų skaičius – ' + count), 350)
    return () => clearTimeout(timeout)
  }, [count])

  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  return <div className="wrap catalog">
    <div className="tools">
      <h1>Lietuvių dainų archyvas</h1>
      <SearchBox kind={kind} q={q} change={value => update('q', value)} suggestions={results.suggestions}/>
      <CatalogTabs kind={kind}/>
      <label className="sort">
        <ArrowDownUp size={16} aria-hidden="true"/>
        <span className="sr-only">Rikiuoti</span>
        <select value={sort === 'name' || sort === 'year' ? sort : 'rank'} onChange={e => update('sort', e.target.value)}>
          <option value="rank">{q ? 'Pagal atitikimą' : 'Numatyta tvarka'}</option>
          <option value="name">Pagal abėcėlę</option>
          <option value="year">Pagal metus</option>
        </select>
      </label>
    </div>
    <p className="sr-only" role="status">{announcement}</p>
    <ViewTransition key={kind} default="none" enter="catalog-list" exit="catalog-list">
      <div>
        {count === 0 ? <div className="empty">
          <h2>Nieko nerasta</h2><p>Pabandykite kitus žodžius arba pašalinkite filtrą.</p>
          <Link to={paths[kind]}>Išvalyti paiešką</Link>
        </div> : <section>
          <h2 className="group-heading">{names[kind]} <span>{count}</span></h2>
          <Rows rows={rows} back={back}/>
          {pages > 1 && <nav className="pages" aria-label="Puslapiai">
            {page > 1 && <Link to={catalogUrl(params, kind, page - 1)} onClick={() => window.scrollTo(0, 0)}
              aria-label="Ankstesnis puslapis"><ChevronLeft/></Link>}
            <span>{page} / {pages}</span>
            {page < pages && <Link to={catalogUrl(params, kind, page + 1)} onClick={() => window.scrollTo(0, 0)}
              aria-label="Kitas puslapis"><ChevronRight/></Link>}
          </nav>}
        </section>}
      </div>
    </ViewTransition>
  </div>
}
