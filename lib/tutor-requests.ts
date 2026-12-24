// Shapes and pure helpers for "find me a tutor" requests. Isomorphic on purpose:
// no server-only imports, so the admin page, the public board and the API
// routes all agree on statuses and limits.

export const TUTOR_REQUEST_STATUSES = ['new', 'contacted', 'matched', 'closed'] as const
export type TutorRequestStatus = (typeof TUTOR_REQUEST_STATUSES)[number]

/** Statuses that still need a tutor. Only these can appear on the public board. */
export const OPEN_TUTOR_REQUEST_STATUSES: readonly TutorRequestStatus[] = ['new', 'contacted']

export const TUTOR_REQUEST_STATUS_LABELS: Record<TutorRequestStatus, string> = {
  new: 'New',
  contacted: 'Family contacted',
  matched: 'Matched with a tutor',
  closed: 'Closed',
}

export const PUBLIC_NOTE_MAX_LENGTH = 200
export const ADMIN_NOTE_MAX_LENGTH = 2000
export const OFFER_MESSAGE_MAX_LENGTH = 300

export function isTutorRequestStatus(value: unknown): value is TutorRequestStatus {
  return typeof value === 'string' && (TUTOR_REQUEST_STATUSES as readonly string[]).includes(value)
}

export function isOpenTutorRequestStatus(status: string | null | undefined) {
  return (OPEN_TUTOR_REQUEST_STATUSES as readonly string[]).includes(status || '')
}

/** A row of the public_tutor_requests view: everything a visitor may see. */
export interface PublicTutorRequest {
  id: string
  subject: string
  location: string
  public_note: string | null
  published_at: string
}

/** Who is looking at the public board, so each card can offer the right next step. */
export type BoardViewer = 'guest' | 'family' | 'tutor_pending' | 'tutor_approved' | 'other'

export interface BoardViewerStatus {
  viewer: BoardViewer
  offeredRequestIds: string[]
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

/** "today", "yesterday", "3 days ago", "2 weeks ago". */
export function formatPostedAgo(isoDate: string, now: Date = new Date()) {
  const posted = new Date(isoDate).getTime()
  if (Number.isNaN(posted)) return ''

  const days = Math.max(0, Math.floor((now.getTime() - posted) / (1000 * 60 * 60 * 24)))
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 14) return `${days} days ago`
  return `${Math.floor(days / 7)} weeks ago`
}
