export type PerformerOption = {
  id: number | string
  name: string
}

export type PerformerDetails = {
  name: string
  birthYear?: number | string | null
  residence?: string | null
  photoUrl?: string | null
  photoMediaId?: string | null
}