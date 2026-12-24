import { useId, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import type { Catalog } from './catalog.ts'
import { fold } from './query.ts'

export function AlbumTracks({ records, ids, change }: {
  records: Catalog, ids: number[], change: (ids: number[]) => void
}) {
  const [query, setQuery] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const field = useId()
  const names = new Map(records.performers.map(p => [p.id, p.name]))
  const titles = new Map(records.songs.map(s => [s.id,
    s.title + ' · ' + (names.get(s.performerId) ?? 'Pateikėjas nepasiekiamas') + (s.id < 0 ? ' (mano)' : '')]))
  const available = records.songs.filter(s => !ids.includes(s.id) && fold(titles.get(s.id)).includes(fold(query)))

  function move(index: number, offset: number) {
    const next = [...ids]
    const [id] = next.splice(index, 1)
    next.splice(index + offset, 0, id)
    change(next)
    setAnnouncement(titles.get(id) + ' – ' + (index + offset + 1) + ' iš ' + ids.length)
  }

  return <fieldset className="tracks">
    <legend>Dainos ({ids.length})</legend>
    <ol>
      {ids.map((id, i) => {
        const name = titles.get(id) ?? 'Daina nepasiekiama'
        return <li key={id}>
          <span>{i + 1}. {name}</span>
          <div className="flex">
            <button type="button" aria-label={'Pakelti aukštyn – ' + name} disabled={!i}
              onClick={() => move(i, -1)}><ArrowUp aria-hidden="true"/></button>
            <button type="button" aria-label={'Nuleisti žemyn – ' + name} disabled={i === ids.length - 1}
              onClick={() => move(i, 1)}><ArrowDown aria-hidden="true"/></button>
            <button type="button" className="danger" aria-label={'Pašalinti – ' + name} onClick={() => {
              change(ids.filter(other => other !== id))
              setAnnouncement('Pašalinta – ' + name)
            }}><X aria-hidden="true"/></button>
          </div>
        </li>
      })}
    </ol>
    <label htmlFor={field}>Ieškoti dainos</label>
    <input id={field} type="search" value={query} onChange={event => {
      event.stopPropagation()
      setQuery(event.target.value)
    }} onKeyDown={event => {
      if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault()
    }}/>
    <div role="status" className="sr-only">{announcement}</div>
    <ul className="track-options" aria-label="Galimos dainos">
      {available.map(({ id }) => <li key={id}>
        <button type="button" onClick={() => {
          change([...ids, id])
          setAnnouncement('Pridėta – ' + titles.get(id))
        }}>
          <Plus aria-hidden="true"/><span><span className="sr-only">Pridėti – </span>{titles.get(id)}</span>
        </button>
      </li>)}
      {!available.length && <li>Daugiau dainų nerasta.</li>}
    </ul>
  </fieldset>
}
