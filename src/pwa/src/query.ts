export const kinds = ['songs', 'performers', 'albums'] as const
export type Kind = typeof kinds[number]
export const names = { songs: 'Dainos', performers: 'Pateikėjai', albums: 'Albumai' }
export const singular = { songs: 'daina', performers: 'pateikėjas', albums: 'albumas' }
export const fields = {
  tipas: 'Įrašo tipas',
  pateikėjas: 'Pateikėjo vardas',
  metai: 'Įrašymo arba gimimo metai',
  vieta: 'Įrašymo arba gyvenamoji vieta',
  albumas: 'Albumo pavadinimas',
  žodžiai: 'Dainos teksto fragmentas',
}
export type Field = keyof typeof fields
const keys = Object.keys(fields) as Field[]
// Keep parsing tipas: in existing links, but the section determines the result type.
export const filters: Record<Kind, Field[]> = {
  songs: ['pateikėjas', 'metai', 'vieta', 'albumas', 'žodžiai'],
  performers: ['pateikėjas', 'metai', 'vieta'],
  albums: ['albumas'],
}

export function fold(value?: string | null) {
  return (value ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim()
}

export function parse(query: string) {
  const tokens = query.match(/(?:[^\s"]+|"[^"]*"?)+/gu) ?? []
  return tokens.map(raw => {
    const colon = raw.indexOf(':')
    const name = colon > 0 ? fold(raw.slice(0, colon)) : ''
    const field = name ? keys.find(k => fold(k) === name) : undefined
    const text = field ? raw.slice(colon + 1) : raw
    return { raw, field, value: fold(text.replaceAll('"', '')) }
  })
}

export type Suggestion = { label: string, value: string, hint: string }

export function suggestions(query: string, kind: Kind, values: Partial<Record<Field, string[]>>): Suggestion[] {
  const tokens = parse(query)
  const last = /\s$/u.test(query) && !tokens.at(-1)?.raw.endsWith(' ') ? undefined : tokens.at(-1)
  const base = last ? query.slice(0, -last.raw.length) : query
  const prefix = last?.value ?? ''
  if (last?.field) {
    const key = last.field
    if (!filters[kind].includes(key)) return []
    const matches: Suggestion[] = []
    const seen = new Set<string>()
    for (const label of values[key] ?? []) {
      if (seen.has(label) || !fold(label).includes(prefix)) continue
      seen.add(label)
      const value = /\s/u.test(label) ? '"' + label + '"' : label
      matches.push({ label, value: base + key + ':' + value + ' ', hint: key })
      if (matches.length === 6) break
    }
    return matches
  }
  return filters[kind].filter(k => fold(k).startsWith(prefix))
    .map(k => ({ label: k + ':', value: base + k + ':', hint: fields[k] }))
}
