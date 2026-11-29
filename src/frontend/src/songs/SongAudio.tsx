import { useEffect, useState } from 'react'
import { ArchiveMedia } from './ArchiveMedia'

type Props = {
  audioMediaId?: string | null
  audioUrl?: string | null
  label: string
  token?: string
}

export default function SongAudio({ audioMediaId, audioUrl, label, token }: Props) {
  if (audioMediaId) {
    const url = `/api/song-audio/${encodeURIComponent(audioMediaId)}`

    if (token) {
      return <PrivateAudio key={`${audioMediaId}:${token}`} url={url} token={token} label={label} />
    }

    return <ArchiveMedia key={url} kind="audio" src={url} label={label} />
  }

  if (audioUrl) {
    return <ArchiveMedia key={audioUrl} kind="audio" src={audioUrl} label={label} />
  }

  return <p className="text-sm text-muted">Garso įrašo nėra.</p>
}

function PrivateAudio({ url, token, label }: {
  url: string
  token: string
  label: string
}) {
  const [attempt, setAttempt] = useState(0)
  const [src, setSrc] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (attempt === 0) return

    const controller = new AbortController()
    let objectUrl = ''

    async function load() {
      try {
        const response = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error(response.status === 404
            ? 'Garso įrašas nerastas arba nepasiekiamas.'
            : `Garso įrašo įkelti nepavyko (HTTP ${response.status}).`)
        }

        const blob = await response.blob()
        if (controller.signal.aborted) return

        objectUrl = URL.createObjectURL(blob)
        setSrc(objectUrl)
      } catch (error) {
        if (controller.signal.aborted) return

        setError(error instanceof TypeError
          ? 'Nepavyko gauti garso įrašo. Patikrink ryšį.'
          : error instanceof Error ? error.message : 'Garso įrašo įkelti nepavyko.')
      }
    }

    void load()

    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, token, attempt])

  if (src) return <ArchiveMedia kind="audio" src={src} label={label} />

  const loading = attempt > 0 && !error

  return (
    <div className="space-y-2">
      {error && <p role="alert" className="text-sm">{error}</p>}
      {loading && <p role="status" className="text-sm text-muted">Įkeliamas garso įrašas…</p>}
      <button
        type="button"
        disabled={loading}
        onClick={() => {
          setError('')
          setAttempt((value) => value + 1)
        }}
        className="min-h-11 cursor-pointer rounded-lg border border-field-border px-3
                   hover:bg-hover disabled:cursor-wait disabled:opacity-60"
      >
        {error ? 'Bandyti dar kartą' : 'Įkelti perklausai'}
      </button>
    </div>
  )
}