import { useEffect, useState, ViewTransition } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowDownUp, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { names, type Kind } from './query.ts'
import type { Results } from './search.ts'
import { SearchBox } from './SearchBox.tsx'
import { Rows } from './Rows.tsx'
import { catalogSort, catalogUrl } from './routes.ts'
import { CatalogTabs } from './CatalogTabs.tsx'

export function Browse({ kind, results, search, pathname, personal }: {
  kind: Kind, results: Results, search: string, pathname: string, personal: boolean
}) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const sort = catalogSort(kind, params)
  const scope = params.get('rodinys') ?? ''
  const reset = new URLSearchParams(params)
  reset.delete('q')
  const { total: count, page, pages } = results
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
      <SearchBox key={kind} kind={kind} q={q} change={value => update('q', value)}
        suggestions={q === (new URLSearchParams(search).get('q') ?? '') ? results.suggestions : []}/>
      <CatalogTabs kind={kind}/>
      <label className="sort">
        <ArrowDownUp size={16} aria-hidden="true"/>
        <span className="sr-only">Rikiuoti</span>
        <select value={sort} onChange={e => update('sort', e.target.value)}>
          <option value="rank">{q ? 'Pagal atitikimą' : 'Numatyta tvarka'}</option>
          <option value="name">Pagal abėcėlę</option>
          {kind !== 'albums' && <option value="year">Pagal metus</option>}
        </select>
      </label>
    </div>
    {personal && <div className="account catalog-actions">
      <div role="group" aria-label="Rodyti įrašus" className="visibility">
        {Object.entries({ '': 'Visi', viesi: 'Vieši', mano: 'Mano' }).map(([value, label]) =>
          <button key={value} aria-pressed={scope === value} onClick={() => update('rodinys', value)}>{label}</button>)}
      </div>
      <Link className="primary" to={pathname + '/prideti' + search}><Plus size={18} aria-hidden="true"/>Pridėti</Link>
    </div>}
    <p className="sr-only" role="status">{announcement}</p>
    <ViewTransition key={kind} default="none" enter="catalog-list" exit="catalog-list">
      <div>
        {count === 0 ? <div className="empty">
          {personal && scope === 'mano' && !q ? <h2>Dar neturite savo įrašų</h2> : <>
            <h2>Nieko nerasta</h2><p>Pabandykite kitus žodžius arba pašalinkite filtrą.</p>
            <Link to={catalogUrl(reset, kind, 1)} replace>Išvalyti paiešką</Link>
          </>}
        </div> : <section>
          <h2 className="group-heading">{names[kind]} <span>{count}</span></h2>
          <Rows rows={results.rows} back={pathname + search}/>
          {pages > 1 && <nav className="pages" aria-label="Puslapiai">
            {page > 1 && <Link to={catalogUrl(params, kind, page - 1)}
              aria-label="Ankstesnis puslapis"><ChevronLeft/></Link>}
            <span>{page} / {pages}</span>
            {page < pages && <Link to={catalogUrl(params, kind, page + 1)}
              aria-label="Kitas puslapis"><ChevronRight/></Link>}
          </nav>}
        </section>}
      </div>
    </ViewTransition>
  </div>
}
