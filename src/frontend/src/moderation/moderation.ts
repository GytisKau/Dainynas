export const entities = { Song: 'Daina', Performer: 'Pateikėjas', Album: 'Albumas' }
export const statuses = { Pending: 'Nenuspręsta', Approved: 'Patvirtinta', Rejected: 'Atmesta' }
export const requestTypes = { Publish: 'Publikavimas', Update: 'Pakeitimai' }
export const entityPaths = { Song: '/dainos', Performer: '/pateikejai', Album: '/albumai' }
export const requestsUrl = '/api/moderation/requests'

export type ModerationRequest = {
  id: number
  entityType: keyof typeof entities
  entityId: number
  entityName: string | null
  requestType: keyof typeof requestTypes
  status: keyof typeof statuses
  submittedAt: string
  submittedByUserId: number | null
  reviewedAt: string | null
  reviewedByUserId: number | null
  rejectionReason: string | null
  proposedData: Record<string, string | number | number[] | null> | null
}

export type ModerationField = {
  key: string
  values: string[]
}

export type ModerationRequestDetails = ModerationRequest & {
  review: {
    original: ModerationField[] | null
    proposed: ModerationField[] | null
    historicalFallback: boolean
  }
}

export function formatDate(value: string) {
  return new Date(value).toLocaleString('lt-LT', { dateStyle: 'short', timeStyle: 'short' })
}
