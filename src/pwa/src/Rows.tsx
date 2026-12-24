import { memo } from 'react'
import { Link } from 'react-router'
import { ChevronRight, LockKeyhole, Music2, Volume2 } from 'lucide-react'
import type { Row } from './search.ts'
import { detailUrl } from './routes.ts'
import { Status } from './PublicationView.tsx'

export const Rows = memo(function Rows({ rows, back, ordered = false }: { rows: Row[], back: string, ordered?: boolean }) {
  return <ol className="entries">
    {rows.map((row, i) => <li key={row.id}>
      <Link className={'entry ' + row.kind} to={detailUrl(row.kind, row.id, back)} state={{ back }}>
        {row.kind === 'songs' && <span className="note">
          {ordered ? String(i + 1).padStart(2, '0') : <Music2 size={18} aria-hidden="true"/>}
        </span>}
        {row.kind === 'performers' && <span className={'initials tone' + Math.abs(row.id) % 4} aria-hidden="true">
          {row.title.split(/\s+/).slice(0, 2).map(s => s[0]).join('')}
        </span>}
        {row.kind === 'albums' && <span className={'cover tone' + Math.abs(row.id) % 4} aria-hidden="true"/>}
        <span className="min-w-0 flex-1">
          <strong>{row.title}</strong>
          <span className="sub">{row.subtitle}</span>
          {row.id < 0 && row.kind === 'songs' && <Status status={row.status}/>}
        </span>
        {row.id < 0 && row.kind !== 'songs' && <LockKeyhole className="private" size={16} role="img" aria-label="Privatus įrašas"/>}
        {row.kind === 'songs' && <>
          {row.audio && <span className="audio" title="Yra garso įrašas">
            <Volume2 size={17} aria-hidden="true" /><span className="sr-only">Yra garso įrašas</span>
          </span>}
          <span className="year">{row.year}</span>
        </>}
        <ChevronRight className="chevron" size={17} aria-hidden="true"/>
      </Link>
    </li>)}
  </ol>
})
