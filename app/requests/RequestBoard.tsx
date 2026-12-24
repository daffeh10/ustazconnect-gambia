'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  OFFER_MESSAGE_MAX_LENGTH,
  type BoardViewer,
  type BoardViewerStatus,
  type PublicTutorRequest,
} from '@/lib/tutor-requests'

export interface BoardRequest extends PublicTutorRequest {
  postedAgo: string
}

interface RequestBoardProps {
  requests: BoardRequest[]
}

type ViewerState = BoardViewer | 'loading' | 'unknown'

const PRIMARY_BUTTON =
  'inline-flex min-h-12 items-center justify-center rounded-lg bg-emerald-600 px-5 py-3 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60'
const SECONDARY_BUTTON =
  'inline-flex min-h-12 items-center justify-center rounded-lg border border-gray-300 bg-white px-5 py-3 font-semibold text-gray-800 hover:bg-gray-50'
const SIGN_IN_HREF = `/login?returnTo=${encodeURIComponent('/requests')}`

export default function RequestBoard({ requests }: RequestBoardProps) {
  const [viewer, setViewer] = useState<ViewerState>('loading')
  const [offeredIds, setOfferedIds] = useState<Set<string>>(new Set())
  const [closedIds, setClosedIds] = useState<Set<string>>(new Set())
  const [openId, setOpenId] = useState('')
  const [message, setMessage] = useState('')
  const [sendingId, setSendingId] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadViewer() {
      try {
        const response = await fetch('/api/tutor-requests/interest', { cache: 'no-store' })
        const payload = (await response.json()) as Partial<BoardViewerStatus> & { error?: string }
        if (!response.ok || !payload.viewer) throw new Error(payload.error || 'Could not check your account.')

        if (isMounted) {
          setViewer(payload.viewer)
          setOfferedIds(new Set(payload.offeredRequestIds ?? []))
        }
      } catch (loadError) {
        console.error('request board viewer check failed', loadError)
        if (isMounted) setViewer('unknown')
      }
    }

    void loadViewer()
    return () => {
      isMounted = false
    }
  }, [])

  function togglePanel(requestId: string) {
    setOpenId((current) => (current === requestId ? '' : requestId))
    setMessage('')
    setError('')
  }

  async function sendOffer(requestId: string) {
    setSendingId(requestId)
    setError('')

    try {
      const response = await fetch('/api/tutor-requests/interest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, message }),
      })
      const payload = (await response.json()) as { ok?: boolean; error?: string }

      // Closed since the page loaded: the card says so itself, no error needed.
      if (response.status === 410) {
        setClosedIds((current) => new Set(current).add(requestId))
        setOpenId('')
        return
      }
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || 'Could not send your offer. Please try again.')
      }

      setOfferedIds((current) => new Set(current).add(requestId))
      setOpenId('')
      setMessage('')
    } catch (sendError) {
      console.error('tutor offer failed', sendError)
      setError(sendError instanceof Error ? sendError.message : 'Could not send your offer.')
    } finally {
      setSendingId('')
    }
  }

  if (requests.length === 0) {
    return (
      <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-900">No open requests right now</h2>
        <p className="mt-2 text-gray-600">
          New requests appear here as families ask us for help. The best way to be first
          in line is a complete profile, so families can also find and book you directly.
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <Link href="/register/tutor" className={PRIMARY_BUTTON}>
            Join as a Tutor
          </Link>
          <Link href="/dashboard" className={SECONDARY_BUTTON}>
            Go to My Dashboard
          </Link>
        </div>
      </div>
    )
  }

  function renderPanel(requestId: string) {
    if (viewer === 'tutor_approved') {
      return (
        <div className="mt-4 rounded-lg border border-emerald-100 bg-emerald-50 p-4">
          <label htmlFor={`offer-${requestId}`} className="block text-sm font-medium text-gray-800">
            A short note for our team (optional)
          </label>
          <textarea
            id={`offer-${requestId}`}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={3}
            maxLength={OFFER_MESSAGE_MAX_LENGTH}
            placeholder="For example: I live nearby and have taught this level for four years."
            className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500"
          />
          <p className="mt-1 text-right text-xs text-gray-500">
            {message.length}/{OFFER_MESSAGE_MAX_LENGTH}
          </p>
          <p className="mt-1 text-sm text-gray-600">
            We will call the family, and if they want to go ahead we will introduce you.
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => void sendOffer(requestId)}
              disabled={sendingId === requestId}
              className={PRIMARY_BUTTON}
            >
              {sendingId === requestId ? 'Sending...' : 'Send My Offer'}
            </button>
            <button type="button" onClick={() => togglePanel(requestId)} className={SECONDARY_BUTTON}>
              Cancel
            </button>
          </div>
        </div>
      )
    }

    const panelText: Record<Exclude<ViewerState, 'tutor_approved' | 'loading'>, string> = {
      guest: 'Sign in to your tutor account to offer. New here? Joining is free.',
      tutor_pending:
        'Your tutor profile is still waiting for approval. Once our team approves it, you can offer to teach.',
      family: 'Only tutors can offer to teach. Looking for a tutor yourself? Leave a request below.',
      other: 'Only tutors can offer to teach.',
      unknown: 'We could not check your account. Please refresh the page and try again.',
    }

    if (viewer === 'loading') return null

    return (
      <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
        <p className="text-gray-700">{panelText[viewer]}</p>
        {viewer === 'guest' && (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <Link href={SIGN_IN_HREF} className={PRIMARY_BUTTON}>
              Sign In
            </Link>
            <Link href="/register/tutor" className={SECONDARY_BUTTON}>
              Join as a Tutor
            </Link>
          </div>
        )}
        {viewer === 'tutor_pending' && (
          <Link href="/dashboard" className={`mt-4 ${SECONDARY_BUTTON}`}>
            Check My Profile
          </Link>
        )}
      </div>
    )
  }

  return (
    <ul className="space-y-4">
      {requests.map((request) => {
        const hasOffered = offeredIds.has(request.id)
        const isClosed = closedIds.has(request.id)
        const isOpen = openId === request.id

        return (
          <li
            key={request.id}
            id={`request-${request.id}`}
            className="scroll-mt-24 rounded-xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="text-lg font-semibold text-gray-900">{request.subject}</h2>
              {request.postedAgo && (
                <p className="text-sm text-gray-500">Posted {request.postedAgo}</p>
              )}
            </div>
            <p className="mt-1 font-medium text-emerald-700">{request.location}</p>
            {request.public_note && <p className="mt-3 text-gray-600">{request.public_note}</p>}

            <div className="mt-4">
              {viewer === 'loading' ? (
                <div className="h-12 w-48 animate-pulse rounded-lg bg-gray-100" />
              ) : hasOffered ? (
                <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                  Offer sent. We will call you if the family wants to go ahead.
                </p>
              ) : isClosed ? (
                <p className="rounded-lg bg-gray-100 px-4 py-3 text-sm text-gray-700">
                  This family has already found a tutor.
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => togglePanel(request.id)}
                  aria-expanded={isOpen}
                  className={isOpen ? SECONDARY_BUTTON : PRIMARY_BUTTON}
                >
                  I can teach this
                </button>
              )}
            </div>

            {isOpen && !hasOffered && !isClosed && renderPanel(request.id)}
            {isOpen && error && (
              <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}
