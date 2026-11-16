import { composeEmail, sendEmail } from '@/lib/email'
import type { createAdminClient } from '@/lib/supabase/admin'
import { getProfileGaps, type ProfileGap } from '@/lib/tutor-listing'

type Database = ReturnType<typeof createAdminClient>

interface NudgeCandidate {
  id: string
  name: string | null
  email: string | null
  profile_photo_url: string | null
  bio: string | null
  available_days: string[] | null
  areas_covered: string[] | null
}

// Give a new tutor two days to finish on their own before writing to them.
const NUDGE_AFTER_HOURS = 48
// A tutor whose profile is still incomplete hears from us again no sooner than
// this. Abdul's rule: one reminder every two months is plenty.
const NUDGE_REPEAT_AFTER_DAYS = 60
const MAX_CANDIDATES = 200
// Keeps one maintenance run short and well inside the email provider's limits.
const MAX_NUDGES_PER_RUN = 25

function getSiteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://tutorconnectgambia.com').replace(/\/$/, '')
}

export function buildProfileNudgeEmail(tutorName: string | null, gaps: ProfileGap[]) {
  return {
    subject: 'Help families choose you on TutorConnect',
    text: composeEmail([
      `Hi ${tutorName?.trim() || 'Tutor'},`,
      '',
      'Your TutorConnect profile is live, and families are comparing tutors now. A few details are still missing from yours:',
      '',
      ...gaps.flatMap((gap) => [`- ${gap.title}. ${gap.reason}`]),
      '',
      `It takes about five minutes: ${getSiteUrl()}/dashboard`,
      '',
      'Families decide quickly, and they choose tutors whose profiles answer their questions. If you need help adding anything, reply to this email.',
    ]),
  }
}

/**
 * Reminder email to each approved tutor whose public profile is missing
 * something families look for: at most one every NUDGE_REPEAT_AFTER_DAYS, and
 * none once the profile is complete. Best-effort: it reports problems and
 * returns, so it can never stop the rest of the scheduled maintenance.
 *
 * Does nothing until `tutor_profiles.profile_nudge_sent_at` exists (see
 * supabase/growth_nov2026_manual.sql), which is what spaces the reminders out.
 */
export async function sendProfileNudges(db: Database, now: Date): Promise<number> {
  try {
    const cutoff = new Date(now.getTime() - NUDGE_AFTER_HOURS * 60 * 60 * 1000)
    const repeatCutoff = new Date(now.getTime() - NUDGE_REPEAT_AFTER_DAYS * 24 * 60 * 60 * 1000)
    const { data, error } = await db
      .from('tutor_profiles')
      .select('id,name,email,profile_photo_url,bio,available_days,areas_covered')
      .eq('is_approved', true)
      .eq('is_active', true)
      .eq('is_test_account', false)
      .or(`profile_nudge_sent_at.is.null,profile_nudge_sent_at.lt.${repeatCutoff.toISOString()}`)
      .lte('created_at', cutoff.toISOString())
      .order('created_at', { ascending: true })
      .limit(MAX_CANDIDATES)

    if (error) {
      console.error('profile nudges skipped', error)
      return 0
    }

    const candidates = ((data ?? []) as NudgeCandidate[]).filter((tutor) => tutor.email)
    if (candidates.length === 0) return 0

    const { data: packageRows, error: packageError } = await db
      .from('tutor_packages')
      .select('tutor_id,is_active')
      .in(
        'tutor_id',
        candidates.map((tutor) => tutor.id)
      )

    // Without the package list we cannot tell who lacks one, so do not claim it.
    const packagesKnown = !packageError
    if (packageError) console.error('profile nudge package lookup failed', packageError)

    const tutorsWithPackage = new Set(
      ((packageRows ?? []) as { tutor_id: string; is_active: boolean | null }[])
        .filter((row) => row.is_active !== false)
        .map((row) => row.tutor_id)
    )

    let sent = 0
    for (const tutor of candidates) {
      if (sent >= MAX_NUDGES_PER_RUN) break

      const gaps = getProfileGaps({
        profilePhotoUrl: tutor.profile_photo_url,
        bio: tutor.bio,
        availableDays: tutor.available_days,
        areasCovered: tutor.areas_covered,
        hasPackage: packagesKnown ? tutorsWithPackage.has(tutor.id) : true,
      })
      if (gaps.length === 0 || !tutor.email) continue

      const result = await sendEmail({ to: tutor.email, ...buildProfileNudgeEmail(tutor.name, gaps) })
      if (!result.sent) continue

      const { error: markError } = await db
        .from('tutor_profiles')
        .update({ profile_nudge_sent_at: now.toISOString() })
        .eq('id', tutor.id)

      if (markError) {
        // Stop rather than risk emailing the same tutors again tomorrow.
        console.error('profile nudge could not be recorded; stopping', markError)
        break
      }
      sent += 1
    }

    return sent
  } catch (error) {
    console.error('profile nudges failed', error)
    return 0
  }
}
