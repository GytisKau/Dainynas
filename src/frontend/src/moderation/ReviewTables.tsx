import type { ModerationField, ModerationRequestDetails } from './moderation'

const fieldLabels: Record<string, string> = {
  name: 'Vardas', birthYear: 'Gimimo metai', residence: 'Gyvenamoji vieta',
  photoUrl: 'Nuotraukos nuoroda', photoMediaId: 'Įkeltos nuotraukos ID',
  title: 'Pavadinimas', lyrics: 'Dainos tekstas', recordingYear: 'Įrašymo metai',
  recordingPlace: 'Įrašymo vieta', performerId: 'Pateikėjas',
  externalArchiveUrl: 'Nuoroda į archyvą', audioUrl: 'Garso įrašo nuoroda',
  audioMediaId: 'Įkelto garso įrašo ID', description: 'Aprašymas', songIds: 'Albumo dainos',
}

function FieldValue({ field, other }: {
  field?: ModerationField
  other?: ModerationField
}) {
  if (!field) return <span className="text-muted">—</span>

  if (field.values.length === 0) {
    return (
      <span className="text-muted">
        {field.key === 'songIds' ? 'Dainų nėra' : 'Nenurodyta'}
      </span>
    )
  }

  if (field.key === 'songIds') {
    return (
      <ol className="list-decimal space-y-1 pl-5">
        {field.values.map((song, index) => (
          <li
            key={song}
            className={other && song !== other.values[index] ? 'font-semibold' : undefined}
          >
            {song}
          </li>
        ))}
      </ol>
    )
  }

  return <span className="whitespace-pre-wrap">{field.values[0]}</span>
}

const cellClass = 'px-3 py-2 align-top wrap-anywhere'

export default function ReviewTables({ item }: { item: ModerationRequestDetails }) {
  const { original, proposed, historicalFallback } = item.review
  const comparing = item.requestType === 'Update'

  const before = new Map(original?.map((field) => [field.key, field]))
  const after = new Map(proposed?.map((field) => [field.key, field]))
  const keys = [...new Set([...before.keys(), ...after.keys()])]

  const caption = comparing
    ? 'Įrašo pakeitimai'
    : historicalFallback ? 'Dabartinė įrašo versija' : 'Publikuoti pateiktas įrašas'

  return (
    <section className={comparing ? 'mt-5' : 'mt-5 max-w-3xl'}>
      {!comparing && historicalFallback && (
        <p className="mb-2 text-sm text-muted">
          Pateikimo metu buvusi įrašo versija šiai užklausai neišsaugota.
        </p>
      )}

      {comparing && !original && (
        <p className="mb-2 text-sm text-muted">
          {historicalFallback
            ? 'Šiai užklausai pradinė įrašo versija neišsaugota.'
            : 'Pradinės įrašo versijos duomenų nėra.'}
        </p>
      )}

      {comparing && !proposed && (
        <p className="mb-2 text-sm text-muted">Siūlomos įrašo versijos duomenų nėra.</p>
      )}

      <div className="overflow-x-auto rounded-xl border border-line">
        <table
          className={`w-full table-fixed border-collapse bg-surface text-sm text-left ${
            comparing ? 'min-w-lg' : ''
          }`}
        >
          <caption className="sr-only">{caption}</caption>

          <thead className="border-b border-line bg-chrome text-muted">
            <tr>
              <th scope="col" className={`${cellClass} w-1/3 font-semibold`}>Laukas</th>
              <th scope="col" className={`${cellClass} font-semibold`}>
                {comparing ? 'Prieš pakeitimą' : 'Reikšmė'}
              </th>
              {comparing && (
                <th scope="col" className={`${cellClass} font-semibold`}>Po pakeitimo</th>
              )}
            </tr>
          </thead>

          <tbody className='divide-y divide-line'>
            {keys.map((key) => {
              const left = before.get(key)
              const right = after.get(key)
              const changed = comparing && original != null && proposed != null && (
                left?.values.length !== right?.values.length ||
                left?.values.some((value, index) => value !== right?.values[index])
              )

              return (
                <tr key={key}>
                  <th
                    scope="row"
                    className={`${cellClass} ${changed ? 'font-semibold text-accent' : 'font-medium'}`}
                  >
                    {fieldLabels[key] ?? key}
                  </th>

                  <td className={cellClass}>
                    <FieldValue field={left} other={right} />
                  </td>

                  {comparing && (
                    <td className={cellClass}>
                      <FieldValue field={right} other={left} />
                    </td>
                  )}
                </tr>
              )
            })}

            {keys.length === 0 && (
              <tr>
                <td colSpan={comparing ? 3 : 2} className={`${cellClass} text-muted`}>
                  Įrašo duomenų nėra.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}