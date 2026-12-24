'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { buildWhatsappLink } from '@/lib/whatsapp'
import {
  ADMIN_NOTE_MAX_LENGTH,
  isOpenTutorRequestStatus,
  PUBLIC_NOTE_MAX_LENGTH,
  TUTOR_REQUEST_STATUS_LABELS,
  TUTOR_REQUEST_STATUSES,
  type TutorRequestStatus,
} from '@/lib/tutor-requests'

interface RequestOffer {
  id: string
  created_at: string
  message: string | null
  tutor: {
    id: string
    name: string
    phone: string | null
    location: string | null
    verification_status: string | null
  } | null
}

interface AdminTutorRequest {
  id: string
  created_at: string
  name: string
  phone: string
  subject: string
  location: string
  details: string | null
  source: string | null
  status: TutorRequestStatus
  admin_note: string | null
  is_public: boolean
  public_note: string | null
  published_at: string | null
  tutors_notified_at: string | null
  tutors_notified_count: number
  matching_tutor_count: number
  offers: RequestOffer[]
}

interface RequestDraft {
  status: TutorRequestStatus
  isPublic: boolean
  publicNote: string
  adminNote: string
  notifyTutors: boolean
}

type ListFilter = 'open' | 'all'

const SMALL_BUTTON =
  'inline-flex min-h-12 items-center justify-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-800 hover:bg-gray-50'

function formatDate(dateString: string) {
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function toDraft(request: AdminTutorRequest): RequestDraft {
  return {
    status: request.status,
    isPublic: request.is_public,
    publicNote: request.public_note || '',
    adminNote: request.admin_note || '',
    notifyTutors: false,
  }
}

async function fetchRequests(): Promise<AdminTutorRequest[]> {
  const response = await fetch('/api/admin/tutor-requests', { cache: 'no-store' })
  const payload = (await response.json()) as { requests?: AdminTutorRequest[]; error?: string }
  if (!response.ok) throw new Error(payload.error || 'Could not load requests.')
  return payload.requests || []
}

function ContactButtons({ phone, whatsappMessage }: { phone: string | null; whatsappMessage: string }) {
  if (!phone) return <p className="text-sm text-gray-500">No phone number given.</p>
  const whatsappHref = buildWhatsappLink(phone, whatsappMessage)

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className={SMALL_BUTTON}>
        Call {phone}
      </a>
      {whatsappHref && (
        <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={SMALL_BUTTON}>
          WhatsApp
        </a>
      )}
    </div>
  )
}

export default function AdminRequestsPage() {
  const [requests, setRequests] = useState<AdminTutorRequest[]>([])
  const [drafts, setDrafts] = useState<Record<string, RequestDraft>>({})
  const [filter, setFilter] = useState<ListFilter>('open')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [processingId, setProcessingId] = useState('')

  function showRequests(rows: AdminTutorRequest[]) {
    setRequests(rows)
    setDrafts(Object.fromEntries(rows.map((request) => [request.id, toDraft(request)])))
  }

  useEffect(() => {
    let isMounted = true

    fetchRequests()
      .then((rows) => {
        if (isMounted) showRequests(rows)
      })
      .catch((loadError: unknown) => {
        console.error(loadError)
        if (isMounted) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load requests.')
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  function updateDraft(requestId: string, changes: Partial<RequestDraft>) {
    setDrafts((current) => ({ ...current, [requestId]: { ...current[requestId], ...changes } }))
  }

  async function saveRequest(request: AdminTutorRequest) {
    const draft = drafts[request.id]
    if (!draft) return

    setProcessingId(request.id)
    setError('')
    setToast('')

    try {
      const response = await fetch('/api/admin/tutor-requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: request.id, ...draft }),
      })
      const payload = (await response.json()) as { ok?: boolean; notifiedCount?: number; error?: string }
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Could not save the request.')

      showRequests(await fetchRequests())
      const notified = payload.notifiedCount ?? 0
      setToast(
        notified > 0
          ? `Saved. ${notified} ${notified === 1 ? 'tutor was' : 'tutors were'} emailed about this request.`
          : 'Saved.'
      )
    } catch (saveError) {
      console.error(saveError)
      setError(saveError instanceof Error ? saveError.message : 'Could not save the request.')
    } finally {
      setProcessingId('')
    }
  }

  const openCount = requests.filter((request) => isOpenTutorRequestStatus(request.status)).length
  const visibleRequests =
    filter === 'open'
      ? requests.filter((request) => isOpenTutorRequestStatus(request.status))
      : requests

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Tutor requests</h1>
        <p className="mt-2 text-gray-600">
          Families who asked us to find them a tutor. Call them, approve a request for the
          public board, and see which tutors offered to help.
        </p>
      </div>

      <div className="mb-6 flex gap-2" role="tablist" aria-label="Filter requests">
        {(['open', 'all'] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={filter === option}
            onClick={() => setFilter(option)}
            className={`min-h-12 rounded-lg px-4 font-semibold ${
              filter === option
                ? 'bg-emerald-600 text-white'
                : 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            {option === 'open' ? `Open (${openCount})` : `All (${requests.length})`}
          </button>
        ))}
      </div>

      {toast && (
        <div role="status" className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-700">
          {toast}
        </div>
      )}
      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-700">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map((item) => (
            <div key={item} className="h-64 animate-pulse rounded-xl border border-gray-200 bg-white" />
          ))}
        </div>
      ) : visibleRequests.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white px-6 py-10 text-center text-gray-500">
          {filter === 'open'
            ? 'No open requests. New ones arrive by email too.'
            : 'No requests yet.'}
        </div>
      ) : (
        <div className="space-y-4">
          {visibleRequests.map((request) => {
            const draft = drafts[request.id] ?? toDraft(request)
            const canNotify =
              draft.isPublic &&
              isOpenTutorRequestStatus(draft.status) &&
              !request.tutors_notified_at &&
              request.matching_tutor_count > 0

            return (
              <article key={request.id} className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900">
                      {request.subject} · {request.location}
                    </h2>
                    <p className="mt-1 text-sm text-gray-600">
                      {formatDate(request.created_at)}
                      {request.source ? ` · from ${request.source}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">
                      {TUTOR_REQUEST_STATUS_LABELS[request.status] ?? request.status}
                    </span>
                    {request.is_public && (
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm text-emerald-800">
                        On public board
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 grid gap-6 lg:grid-cols-2">
                  <section>
                    <h3 className="text-sm font-semibold uppercase text-gray-500">Family</h3>
                    <p className="mt-2 font-medium text-gray-900">{request.name}</p>
                    <ContactButtons
                      phone={request.phone}
                      whatsappMessage={`Hello ${request.name}, this is TutorConnect Gambia about your request for a ${request.subject} tutor in ${request.location}.`}
                    />
                    {request.details && (
                      <p className="mt-3 whitespace-pre-wrap text-sm text-gray-700">{request.details}</p>
                    )}
                  </section>

                  <section>
                    <h3 className="text-sm font-semibold uppercase text-gray-500">
                      Tutor offers ({request.offers.length})
                    </h3>
                    {request.offers.length === 0 ? (
                      <p className="mt-2 text-sm text-gray-500">
                        {request.is_public
                          ? 'No tutor has offered yet.'
                          : 'Tutors can offer once the request is on the public board.'}
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-3">
                        {request.offers.map((offer) => (
                          <li key={offer.id} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                            {offer.tutor ? (
                              <>
                                <p className="font-medium text-gray-900">
                                  {offer.tutor.name}
                                  <span className="font-normal text-gray-600">
                                    {offer.tutor.location ? ` · ${offer.tutor.location}` : ''}
                                    {offer.tutor.verification_status ? ` · ${offer.tutor.verification_status}` : ''}
                                  </span>
                                </p>
                                <p className="text-xs text-gray-500">Offered {formatDate(offer.created_at)}</p>
                                {offer.message && <p className="mt-2 text-sm text-gray-700">{offer.message}</p>}
                                <ContactButtons
                                  phone={offer.tutor.phone}
                                  whatsappMessage={`Hello ${offer.tutor.name}, this is TutorConnect Gambia about the ${request.subject} request in ${request.location}.`}
                                />
                                <Link
                                  href={`/tutor/${offer.tutor.id}`}
                                  target="_blank"
                                  className="mt-2 inline-flex min-h-12 items-center text-sm font-semibold text-emerald-700 hover:text-emerald-800"
                                >
                                  View public profile
                                </Link>
                              </>
                            ) : (
                              <p className="text-sm text-gray-500">This tutor account no longer exists.</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>

                <div className="mt-6 grid gap-4 border-t border-gray-100 pt-5 md:grid-cols-2">
                  <div>
                    <label htmlFor={`status-${request.id}`} className="mb-1 block text-sm font-medium text-gray-700">
                      Status
                    </label>
                    <select
                      id={`status-${request.id}`}
                      value={draft.status}
                      onChange={(event) =>
                        updateDraft(request.id, { status: event.target.value as TutorRequestStatus })
                      }
                      className="min-h-12 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 focus:ring-2 focus:ring-emerald-500"
                    >
                      {TUTOR_REQUEST_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {TUTOR_REQUEST_STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      Matched or closed requests leave the public board.
                    </p>
                  </div>
                  <div>
                    <label htmlFor={`admin-note-${request.id}`} className="mb-1 block text-sm font-medium text-gray-700">
                      Team notes (private)
                    </label>
                    <textarea
                      id={`admin-note-${request.id}`}
                      value={draft.adminNote}
                      onChange={(event) => updateDraft(request.id, { adminNote: event.target.value })}
                      rows={3}
                      maxLength={ADMIN_NOTE_MAX_LENGTH}
                      className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="mt-4 rounded-lg border border-gray-200 p-4">
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 font-medium text-gray-900">
                    <input
                      type="checkbox"
                      checked={draft.isPublic}
                      onChange={(event) => updateDraft(request.id, { isPublic: event.target.checked })}
                      className="h-5 w-5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    Show on the public board so tutors can offer
                  </label>

                  {draft.isPublic && (
                    <div className="mt-3">
                      <label htmlFor={`public-note-${request.id}`} className="mb-1 block text-sm font-medium text-gray-700">
                        Short note tutors will see (optional)
                      </label>
                      <input
                        id={`public-note-${request.id}`}
                        type="text"
                        value={draft.publicNote}
                        onChange={(event) => updateDraft(request.id, { publicNote: event.target.value })}
                        maxLength={PUBLIC_NOTE_MAX_LENGTH}
                        placeholder="For example: Grade 9, two afternoons a week"
                        className="min-h-12 w-full rounded-lg border border-gray-300 px-4 py-3 focus:ring-2 focus:ring-emerald-500"
                      />
                      <p className="mt-1 text-xs text-gray-500">
                        Never put the family&rsquo;s name, phone number or exact address here.
                      </p>

                      <div className="mt-3 rounded-lg bg-gray-50 p-3 text-sm">
                        <p className="font-medium text-gray-500">Tutors will see exactly this:</p>
                        <p className="mt-1 font-semibold text-gray-900">{request.subject}</p>
                        <p className="text-emerald-700">{request.location}</p>
                        {draft.publicNote.trim() && <p className="text-gray-600">{draft.publicNote.trim()}</p>}
                      </div>

                      {request.tutors_notified_at ? (
                        <p className="mt-3 text-sm text-gray-600">
                          {request.tutors_notified_count}{' '}
                          {request.tutors_notified_count === 1 ? 'tutor was' : 'tutors were'} emailed on{' '}
                          {formatDate(request.tutors_notified_at)}.
                        </p>
                      ) : request.matching_tutor_count === 0 ? (
                        <p className="mt-3 text-sm text-gray-600">
                          No approved tutor teaches this subject in or near this area, so there is
                          no one to email. Tutors can still find it on the board.
                        </p>
                      ) : (
                        <label className="mt-3 flex min-h-12 cursor-pointer items-center gap-3 text-sm text-gray-800">
                          <input
                            type="checkbox"
                            checked={draft.notifyTutors}
                            disabled={!canNotify}
                            onChange={(event) => updateDraft(request.id, { notifyTutors: event.target.checked })}
                            className="h-5 w-5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          Also email the {request.matching_tutor_count}{' '}
                          {request.matching_tutor_count === 1 ? 'tutor who teaches' : 'tutors who teach'} this
                          subject in or near {request.location} (once only)
                        </label>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void saveRequest(request)}
                  disabled={processingId === request.id}
                  className="mt-4 inline-flex min-h-12 items-center justify-center rounded-lg bg-emerald-600 px-6 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {processingId === request.id ? 'Saving...' : 'Save'}
                </button>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
