import type { CSSProperties } from 'react'
import type { ModerationField, ModerationRequestDetails } from './moderation'

const fieldLabels: Record<string, string> = {
  name: 'Vardas', birthYear: 'Gimimo metai', residence: 'Gyvenamoji vieta',
  photoUrl: 'Nuotraukos nuoroda', photoMediaId: 'Įkeltos nuotraukos ID',
  title: 'Pavadinimas', lyrics: 'Dainos tekstas', recordingYear: 'Įrašymo metai',
  recordingPlace: 'Įrašymo vieta', performerId: 'Pateikėjas',
  externalArchiveUrl: 'Nuoroda į archyvą', audioUrl: 'Garso įrašo nuoroda',
  audioMediaId: 'Įkelto garso įrašo ID', description: 'Aprašymas', songIds: 'Albumo dainos',
}

type TableProps = {
  caption: string
  fields: ModerationField[] | null
  other?: ModerationField[] | null
  unavailable: string
}

function VersionTable({ caption, fields, other, unavailable }: TableProps) {
  return (
    <table className="w-full table-fixed self-start border-collapse rounded-xl bg-surface text-left">
      <caption className="pb-2 text-left text-xl font-semibold">{caption}</caption>
      <tbody>
        {!fields && <tr><td className="border border-line p-3 text-muted">{unavailable}</td></tr>}
        {fields?.map(({ key, values }) => {
          const otherValues = other?.find((field) => field.key === key)?.values
          const changed = otherValues !== undefined && (
            otherValues.length !== values.length || values.some((value, i) => value !== otherValues[i])
          )

          return (
            <tr key={key} className={changed ? 'bg-hover' : undefined}>
              <th scope="row" className="w-2/5 border border-line p-3 align-top font-medium wrap-anywhere">
                {fieldLabels[key] ?? key}
                {changed && <span className="mt-1 block text-sm font-semibold text-accent">Pakeista</span>}
              </th>
              <td className="border border-line p-3 align-top wrap-anywhere whitespace-pre-wrap">
                {key === 'songIds' && values.length > 0 ? (
                  <ol className="list-decimal space-y-1 pl-5">
                    {values.map((song, i) => (
                      <li key={song} className={changed && otherValues?.[i] !== song ? 'font-semibold' : undefined}>
                        {song}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <span className={changed ? 'font-semibold' : undefined}>
                    {values[0] ?? (key === 'songIds' ? 'Dainų nėra' : 'Nenurodyta')}
                  </span>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export default function ReviewTables({ item }: { item: ModerationRequestDetails }) {
  const { original, proposed, historicalFallback } = item.review

  if (item.requestType === 'Publish') {
    return (
      <section className="mt-5 max-w-3xl">
        {historicalFallback && (
          <p className="mb-2 text-muted">Pateikimo metu buvusi įrašo versija šiai užklausai neišsaugota.</p>
        )}
        <VersionTable
          caption={historicalFallback ? 'Dabartinė įrašo versija' : 'Publikuoti pateiktas įrašas'}
          fields={original}
          unavailable="Įrašo duomenų nėra."
        />
      </section>
    )
  }

  return (
    <section
      className="mt-5 grid min-w-0 gap-5 md:grid-cols-2 md:gap-y-0"
      style={{ '--review-rows': 1 + Math.max(original?.length ?? 1, proposed?.length ?? 1) } as CSSProperties}
      data-review-comparison=""
    >
      <VersionTable
        caption="Pradinė įrašo versija"
        fields={original}
        other={proposed}
        unavailable={historicalFallback
          ? 'Šiai užklausai pradinė įrašo versija neišsaugota.'
          : 'Pradinės įrašo versijos duomenų nėra.'}
      />
      <VersionTable
        caption="Siūloma įrašo versija"
        fields={proposed}
        other={original}
        unavailable="Siūlomos įrašo versijos duomenų nėra."
      />
    </section>
  )
}
