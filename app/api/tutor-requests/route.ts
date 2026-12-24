import { NextResponse } from 'next/server'
import { buildPublicUrl } from '@/lib/auth'
import { composeEmail, getAdminNotificationEmail, sendEmail } from '@/lib/email'
import { isTrustedOrigin } from '@/lib/request-origin'
import { isCaptchaEnforced, verifyCaptchaToken } from '@/lib/captcha-server'
import { CAPTCHA_FAILED_MESSAGE } from '@/lib/captcha'
import { createAdminClient } from '@/lib/supabase/admin'

const DUPLICATE_WINDOW_MINUTES = 10
// This endpoint is open to the public, so cap what a script could do with it.
// Past the first limit, requests are still saved but stop emailing us, which
// protects the email allowance that payment and booking messages depend on.
// Past the second, they are refused.
const MAX_EMAILS_PER_HOUR = 15
const MAX_REQUESTS_PER_HOUR = 60

function singleLine(value: string) {
  return value.replace(/[\r\n]+/g, ' ')
}

function getString(value: unknown, maxLength: number) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function isMissingTableError(message: string) {
  const normalized = message.toLowerCase()
  return (
    normalized.includes('tutor_requests') &&
    (normalized.includes('does not exist') ||
      normalized.includes('schema cache') ||
      normalized.includes('could not find'))
  )
}

export async function POST(request: Request) {
  try {
    const contentLength = Number(request.headers.get('content-length') || 0)
    if (contentLength > 10_000) {
      return NextResponse.json({ error: 'Request too large.' }, { status: 413 })
    }
    if (!isTrustedOrigin(request)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body: unknown = await request.json()
    const fields = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const name = getString(fields.name, 120)
    const phone = getString(fields.phone, 30)
    const subject = getString(fields.subject, 100)
    const location = getString(fields.location, 100)
    const details = getString(fields.details, 1000)
    const source = getString(fields.source, 200)

    // A filled honeypot is a bot. Answer as if it worked so it does not retry.
    if (getString(fields.website, 200)) {
      return NextResponse.json({ ok: true })
    }

    if (isCaptchaEnforced()) {
      const check = await verifyCaptchaToken(getString(fields.captchaToken, 2048), 'tutor_request')
      // If Cloudflare itself cannot be reached, let the family through: the
      // honeypot and the hourly limits below still stop a flood.
      if (check === 'failed') {
        return NextResponse.json({ error: CAPTCHA_FAILED_MESSAGE }, { status: 403 })
      }
    }

    const phoneDigits = phone.replace(/\D/g, '')
    if (!name || !subject || !location || phoneDigits.length < 7 || phoneDigits.length > 15) {
      return NextResponse.json(
        { error: 'Please give your name, a phone number, the subject and your area.' },
        { status: 400 }
      )
    }

    const supabase = createAdminClient()
    let isStored = false

    const duplicateSince = new Date(Date.now() - DUPLICATE_WINDOW_MINUTES * 60 * 1000).toISOString()
    const { data: recent, error: recentError } = await supabase
      .from('tutor_requests')
      .select('id')
      .eq('phone_digits', phoneDigits)
      .eq('subject', subject)
      .gte('created_at', duplicateSince)
      .limit(1)

    // The same family pressing the button twice is one request, not two emails.
    if (!recentError && (recent ?? []).length > 0) {
      return NextResponse.json({ ok: true })
    }

    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const { count: recentCount, error: countError } = await supabase
      .from('tutor_requests')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', hourAgo)
    const requestsThisHour = countError ? 0 : recentCount ?? 0

    if (requestsThisHour >= MAX_REQUESTS_PER_HOUR) {
      console.error('tutor request refused: hourly limit reached')
      return NextResponse.json(
        { error: 'We are receiving a lot of requests right now. Please try again in an hour.' },
        { status: 429 }
      )
    }

    const { error: insertError } = await supabase.from('tutor_requests').insert({
      name,
      phone,
      phone_digits: phoneDigits,
      subject,
      location,
      details: details || null,
      source: source || null,
    })

    if (!insertError) {
      isStored = true
    } else if (isMissingTableError(insertError.message)) {
      // The table arrives with supabase/growth_nov2026_manual.sql. Until it is
      // run, the email below is the only record, so it must not be skipped.
      console.warn('tutor_requests table is missing; relying on the notification email.')
    } else {
      console.error('tutor request insert failed', insertError)
    }

    if (isStored && requestsThisHour >= MAX_EMAILS_PER_HOUR) {
      console.warn('tutor request saved without email: hourly email limit reached')
      return NextResponse.json({ ok: true })
    }

    const emailResult = await sendEmail({
      to: getAdminNotificationEmail(),
      subject: singleLine(`Tutor request: ${subject} in ${location}`),
      text: composeEmail([
        'A family asked TutorConnect to find them a tutor.',
        '',
        `Name: ${name}`,
        `Phone: ${phone}`,
        `Subject: ${subject}`,
        `Area: ${location}`,
        ...(details ? [`Notes: ${details}`] : []),
        ...(source ? [`Sent from: ${source}`] : []),
        '',
        'Call or message them while the need is fresh. To show it to tutors on the',
        'public board, approve it here:',
        buildPublicUrl('/admin/requests'),
      ]),
    })

    if (!isStored && !emailResult.sent) {
      return NextResponse.json(
        { error: 'We could not save your request. Please try again in a moment.' },
        { status: 503 }
      )
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('tutor request failed', error)
    return NextResponse.json({ error: 'Could not send your request.' }, { status: 500 })
  }
}
