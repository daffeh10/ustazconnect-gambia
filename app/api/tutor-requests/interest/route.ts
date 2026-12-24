import { NextResponse } from 'next/server'
import { buildPublicUrl } from '@/lib/auth'
import { composeEmail, getAdminNotificationEmail, sendEmail } from '@/lib/email'
import { isTrustedOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import {
  isUuid,
  OFFER_MESSAGE_MAX_LENGTH,
  type BoardViewerStatus,
} from '@/lib/tutor-requests'

interface TutorProfileRow {
  id: string
  name: string
  phone: string | null
  location: string | null
  verification_status: string | null
  is_approved: boolean | null
  is_active: boolean | null
}

interface FamilyRequestRow {
  id: string
  name: string
  phone: string
  subject: string
  location: string
  details: string | null
}

function singleLine(value: string) {
  return value.replace(/[\r\n]+/g, ' ').trim()
}

async function getSignedInUserId() {
  const authSupabase = await createServerClient()
  const {
    data: { user },
    error,
  } = await authSupabase.auth.getUser()
  if (!user) return null
  if (error) throw error
  return user.id
}

async function getTutorProfile(userId: string) {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('tutor_profiles')
    .select('id,name,phone,location,verification_status,is_approved,is_active')
    .eq('user_id', userId)
    .maybeSingle<TutorProfileRow>()
  if (error) throw error
  return data
}

function isBookableTutor(tutor: TutorProfileRow) {
  return tutor.is_approved === true && tutor.is_active !== false
}

/** Who is viewing the board, and which requests this tutor already offered on. */
export async function GET() {
  try {
    const userId = await getSignedInUserId()
    if (!userId) {
      return NextResponse.json<BoardViewerStatus>({ viewer: 'guest', offeredRequestIds: [] })
    }

    const tutor = await getTutorProfile(userId)
    if (tutor) {
      const supabase = createAdminClient()
      const { data, error } = await supabase
        .from('tutor_request_interests')
        .select('request_id')
        .eq('tutor_id', tutor.id)
      if (error) console.error('could not load tutor offers', error)

      return NextResponse.json<BoardViewerStatus>({
        viewer: isBookableTutor(tutor) ? 'tutor_approved' : 'tutor_pending',
        offeredRequestIds: ((data ?? []) as { request_id: string }[]).map((row) => row.request_id),
      })
    }

    const supabase = createAdminClient()
    const { data: family, error: familyError } = await supabase
      .from('family_profiles')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle<{ id: string }>()
    if (familyError) throw familyError

    return NextResponse.json<BoardViewerStatus>({
      viewer: family ? 'family' : 'other',
      offeredRequestIds: [],
    })
  } catch (error) {
    console.error('request board viewer lookup failed', error)
    return NextResponse.json({ error: 'Could not check your account.' }, { status: 500 })
  }
}

/** A tutor says "I can teach this". The team is emailed both sides and calls the family. */
export async function POST(request: Request) {
  try {
    if (!isTrustedOrigin(request)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const userId = await getSignedInUserId()
    if (!userId) {
      return NextResponse.json(
        { error: 'Please sign in to your tutor account first.' },
        { status: 401 }
      )
    }

    const tutor = await getTutorProfile(userId)
    if (!tutor) {
      return NextResponse.json({ error: 'Only tutors can offer to teach.' }, { status: 403 })
    }
    if (!isBookableTutor(tutor)) {
      return NextResponse.json(
        { error: 'Your tutor profile needs to be approved before you can offer.' },
        { status: 403 }
      )
    }

    const body: unknown = await request.json()
    const fields = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const requestId = fields.requestId
    const message =
      typeof fields.message === 'string'
        ? fields.message.trim().slice(0, OFFER_MESSAGE_MAX_LENGTH)
        : ''

    if (!isUuid(requestId)) {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Checked against the public view, so a tutor can only offer on a request
    // that an admin has approved and that still needs a tutor.
    const { data: openRequest, error: openError } = await supabase
      .from('public_tutor_requests')
      .select('id')
      .eq('id', requestId)
      .maybeSingle<{ id: string }>()
    if (openError) throw openError
    if (!openRequest) {
      return NextResponse.json(
        { error: 'This family has already found a tutor, or the request has closed.' },
        { status: 410 }
      )
    }

    const { error: insertError } = await supabase.from('tutor_request_interests').insert({
      request_id: requestId,
      tutor_id: tutor.id,
      message: message || null,
    })

    // 23505 = this tutor already offered on this request. Treat it as success,
    // and do not email the team a second time.
    if (insertError?.code === '23505') {
      return NextResponse.json({ ok: true })
    }
    if (insertError) throw insertError

    const { data: familyRequest, error: familyError } = await supabase
      .from('tutor_requests')
      .select('id,name,phone,subject,location,details')
      .eq('id', requestId)
      .maybeSingle<FamilyRequestRow>()
    if (familyError) console.error('could not load the family request for the alert', familyError)

    const subject = familyRequest?.subject ?? 'a subject'
    const location = familyRequest?.location ?? 'an area'
    const emailResult = await sendEmail({
      to: getAdminNotificationEmail(),
      subject: singleLine(`Tutor offer: ${tutor.name} can teach ${subject} in ${location}`),
      text: composeEmail([
        'A tutor offered to teach a family from the public request board.',
        '',
        'TUTOR',
        `Name: ${tutor.name}`,
        `Phone: ${tutor.phone || 'not given'}`,
        `Based in: ${tutor.location || 'not given'}`,
        `Review level: ${tutor.verification_status || 'basic'}`,
        `Profile: ${buildPublicUrl(`/tutor/${tutor.id}`)}`,
        ...(message ? [`Their note: ${message}`] : []),
        '',
        'FAMILY',
        ...(familyRequest
          ? [
              `Name: ${familyRequest.name}`,
              `Phone: ${familyRequest.phone}`,
              `Wants: ${familyRequest.subject} in ${familyRequest.location}`,
              ...(familyRequest.details ? [`Their notes: ${familyRequest.details}`] : []),
            ]
          : ['Open the request in admin to see the family.']),
        '',
        'Call the family, introduce the tutor, then mark the request as matched:',
        buildPublicUrl('/admin/requests'),
      ]),
    })

    if (!emailResult.sent) {
      // The offer is saved and shows in /admin/requests, so it is not lost.
      console.error('tutor offer alert email failed', emailResult.error)
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('tutor offer failed', error)
    return NextResponse.json({ error: 'Could not send your offer. Please try again.' }, { status: 500 })
  }
}
