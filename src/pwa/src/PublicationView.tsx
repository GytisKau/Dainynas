import { CircleCheck, CircleX, Clock3, ExternalLink, Globe2, LockKeyhole } from 'lucide-react'
import type { PerformerFields, PublicationStatus, Song } from './catalog.ts'

export type SongFields = Omit<Song, 'id' | 'performerId' | 'publication'>

const states = {
  Cancelled: ['Privati', LockKeyhole],
  Pending: ['Laukia patvirtinimo', Clock3],
  Rejected: ['Atmesta', CircleX],
  Approved: ['Patvirtinta', CircleCheck],
  Published: ['Paskelbta', Globe2],
} as const

export function Status({ status = 'Cancelled' }: { status?: PublicationStatus }) {
  const [label, Icon] = states[status]
  return <span className={'pub-status ' + status}><Icon size={15} aria-hidden="true"/>{label}</span>
}

export function When({ date }: { date: string }) {
  return <time dateTime={date}>{new Date(date).toLocaleString('lt-LT', {
    dateStyle: 'medium', timeStyle: 'short',
  })}</time>
}

export function PerformerPreview({ performer }: { performer: PerformerFields }) {
  return <div className="review-preview">
    <strong>{performer.name}</strong>
    {performer.birthYear && <span>Gimimo metai – {performer.birthYear}</span>}
    {performer.residence && <span>Gyvenamoji vieta – {performer.residence}</span>}
    {performer.photoUrl && <a href={performer.photoUrl} target="_blank" rel="noreferrer">
      Nuotrauka <ExternalLink size={15} aria-hidden="true"/></a>}
  </div>
}

export function SongPreview({ song }: { song: SongFields }) {
  return <div className="review-preview">
    <strong>{song.title}</strong>
    {song.recordingYear && <span>Įrašymo metai – {song.recordingYear}</span>}
    {song.recordingPlace && <span>Įrašymo vieta – {song.recordingPlace}</span>}
    {song.lyrics && <div className="review-lyrics">{song.lyrics}</div>}
    {song.audioUrl && <audio controls preload="none" src={song.audioUrl} aria-label={song.title}/>}
    {song.externalArchiveUrl && <a href={song.externalArchiveUrl} target="_blank" rel="noreferrer">
      Archyvo šaltinis <ExternalLink size={15} aria-hidden="true"/></a>}
  </div>
}
