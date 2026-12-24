import { NextResponse } from 'next/server'
import { getAdminContext, hasAdminRole } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { buildPublicUrl } from '@/lib/auth'
import { composeEmail, sendEmail } from '@/lib/email'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  findTutorsForRequest,
  loadNotifiableTutors,
  type NotifiableTutor,
} from '@/lib/tutor-request-matching'
import {
  ADMIN_NOTE_MAX_LENGTH,
  isOpenTutorRequestStatus,
  isTutorRequestStatus,
  isUuid,
  PUBLIC_NOTE_MAX_LENGTH,
} from '@/lib/tutor-requests'

// Emailing up to ten tutors one by one can take a while on a cold start.
export const maxDuration = 60

// Resend's free plan accepts two emails a second.
const EMAIL_SPACING_MS = 600
const REQUEST_LIST_LIMIT = 200

const REQUEST_COLUMNS =
  'id,created_at,name,phone,subject,location,details,source,status,admin_note,is_public,public_note,published_at,tutors_notified_at,tutors_notified_count'

interface RequestRow {
  id: string
  created_at: string
  name: string
  phone: string
  subject: string
  location: string
  details: string | null
  source: string | null
  status: string
  admin_note: string | null
  is_public: boolean
  public_note: string | null
  published_at: string | null
  tutors_notified_at: string | null
  tutors_notified_count: number
}

interface OfferRow {
  id: string
  created_at: string
  request_id: string
  message: string | null
  tutor_id: string
}

interface OfferTutorRow {
  id: string
  name: string
  phone: string | null
  location: string | null
  verification_status: string | null
}

function isMissingSchemaError(message: string) {
  const normalized = message.toLowerCase()
  return (
    normalized.includes('does not exist') ||
    normalized.includes('schema cache') ||
    normalized.includes('could not find')
  )
}

async function requireAdmin() {
  const { admin } = await getAdminContext()
  return admin && hasAdminRole(admin, ['owner', 'admin']) ? admin : null
}

export async function GET() {
  try {
    if (!(await requireAdmin())) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const supabase = createAdminClient()
    const { data: requestData, error: requestError } = await supabase
      .from('tutor_requests')
      .select(REQUEST_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(REQUEST_LIST_LIMIT)

    if (requestError) {
      if (isMissingSchemaError(requestError.message)) {
        return NextResponse.json(
          {
            error:
              'The request board is not set up yet. Run supabase/tutor_requests_board_dec2026_manual.sql in Supabase.',
          },
          { status: 503 }
        )
      }
      throw requestError
    }

    const requests = (requestData ?? []) as RequestRow[]
    const requestIds = requests.map((request) => request.id)

    const [offersResult, tutors] = await Promise.all([
      requestIds.length > 0
        ? supabase
            .from('tutor_request_interests')
            .select('id,created_at,request_id,message,tutor_id')
            .in('request_id', requestIds)
            .order('created_at', { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      loadNotifiableTutors(),
    ])

    if (offersResult.error) throw offersResult.error
    const offers = (offersResult.data ?? []) as OfferRow[]

    const offerTutorIds = Array.from(new Set(offers.map((offer) => offer.tutor_id)))
    const offerTutors = new Map<string, OfferTutorRow>()
    if (offerTutorIds.length > 0) {
      const { data: tutorRows, error: tutorError } = await supabase
        .from('tutor_profiles')
        .select('id,name,phone,location,verification_status')
        .in('id', offerTutorIds)
      if (tutorError) throw tutorError
      for (const tutor of (tutorRows ?? []) as OfferTutorRow[]) offerTutors.set(tutor.id, tutor)
    }

    return NextResponse.json({
      requests: requests.map((request) => ({
        ...request,
        matching_tutor_count: findTutorsForRequest(tutors, request).length,
        offers: offers
          .filter((offer) => offer.request_id === request.id)
          .map((offer) => ({
            id: offer.id,
            created_at: offer.created_at,
            message: offer.message,
            tutor: offerTutors.get(offer.tutor_id) ?? null,
          })),
      })),
    })
  } catch (error) {
    console.error('admin tutor requests fetch failed', error)
    return NextResponse.json({ error: 'Could not load requests.' }, { status: 500 })
  }
}

function singleLine(value: string) {
  return value.replace(/[\r\n]+/g, ' ').trim()
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || 'there'
}

async function emailTutorsAboutRequest(tutors: NotifiableTutor[], request: RequestRow) {
  let sentCount = 0
  const boardUrl = buildPublicUrl(`/requests#request-${request.id}`)

  for (const [index, tutor] of tutors.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, EMAIL_SPACING_MS))

    const result = await sendEmail({
      to: tutor.email,
      subject: singleLine(`A family in ${request.location} needs a ${request.subject} tutor`),
      text: composeEmail([
        `Hi ${firstName(tutor.name)},`,
        '',
        `A family in ${request.location} asked TutorConnect to find them a ${request.subject} tutor.`,
        ...(request.public_note ? [`What they need: ${request.public_note}`] : []),
        '',
        'If you can teach them, open the link below and tap "I can teach this".',
        'We will call the family and introduce you.',
        boardUrl,
        '',
        `You are getting this because you teach ${request.subject} near ${request.location} on TutorConnect Gambia.`,
      ]),
    })

    if (result.sent) sentCount += 1
  }

  return sentCount
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin()
    if (!admin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body: unknown = await request.json()
    const fields = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const requestId = fields.requestId
    const status = fields.status
    const isPublic = fields.isPublic === true
    const notifyTutors = fields.notifyTutors === true
    const publicNote = typeof fields.publicNote === 'string' ? fields.publicNote.trim() : ''
    const adminNote = typeof fields.adminNote === 'string' ? fields.adminNote.trim() : ''

    if (
      !isUuid(requestId) ||
      !isTutorRequestStatus(status) ||
      publicNote.length > PUBLIC_NOTE_MAX_LENGTH ||
      adminNote.length > ADMIN_NOTE_MAX_LENGTH
    ) {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
    }

    const supabase = createAdminClient()
    const { data: current, error: currentError } = await supabase
      .from('tutor_requests')
      .select(REQUEST_COLUMNS)
      .eq('id', requestId)
      .maybeSingle<RequestRow>()

    if (currentError) throw currentError
    if (!current) {
      return NextResponse.json({ error: 'Request not found.' }, { status: 404 })
    }

    // The 60-day window on the public board counts from when it was last made
    // public, so re-publishing an old request gives it a fresh window.
    const publishedAt =
      isPublic && !current.is_public ? new Date().toISOString() : current.published_at

    const { data: saved, error: updateError } = await supabase
      .from('tutor_requests')
      .update({
        status,
        is_public: isPublic,
        public_note: publicNote || null,
        published_at: publishedAt,
        admin_note: adminNote || null,
      })
      .eq('id', requestId)
      .select(REQUEST_COLUMNS)
      .maybeSingle<RequestRow>()

    if (updateError) throw updateError
    if (!saved) {
      return NextResponse.json({ error: 'Request not found.' }, { status: 404 })
    }

    // Tutors are emailed at most once per request, and only about one that is
    // public and still needs a tutor, so the link in the email always works.
    let notifiedCount = 0
    if (
      notifyTutors &&
      saved.is_public &&
      isOpenTutorRequestStatus(saved.status) &&
      !saved.tutors_notified_at
    ) {
      // Claim the send first, so a double click cannot email tutors twice.
      const { data: claimed, error: claimError } = await supabase
        .from('tutor_requests')
        .update({ tutors_notified_at: new Date().toISOString() })
        .eq('id', requestId)
        .is('tutors_notified_at', null)
        .select('id')
        .maybeSingle<{ id: string }>()

      if (claimError) throw claimError

      if (claimed) {
        const recipients = findTutorsForRequest(await loadNotifiableTutors(), saved)
        notifiedCount = await emailTutorsAboutRequest(recipients, saved)

        const { error: countError } = await supabase
          .from('tutor_requests')
          .update({ tutors_notified_count: notifiedCount })
          .eq('id', requestId)
        if (countError) console.error('could not record tutor alert count', countError)
      }
    }

    await writeAdminAuditLog({
      admin,
      action: 'tutor_request.updated',
      targetType: 'tutor_request',
      targetId: requestId,
      metadata: { status, isPublic, notifiedCount },
    })

    return NextResponse.json({ ok: true, notifiedCount })
  } catch (error) {
    console.error('admin tutor request update failed', error)
    return NextResponse.json({ error: 'Could not update the request.' }, { status: 500 })
  }
}
