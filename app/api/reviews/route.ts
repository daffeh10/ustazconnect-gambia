import { NextResponse } from 'next/server'
import { isTrustedOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { formatPublicTutorName } from '@/lib/tutor-review'
import { isUuid } from '@/lib/tutor-requests'

const COMMENT_MAX_LENGTH = 1000

/**
 * The only way to leave a review. Everything that makes a review trustworthy is
 * decided here, never in the browser: the reviewer is a family, they have had a
 * completed lesson with this tutor, they review each tutor once, and the name
 * shown is taken from their profile.
 */
export async function POST(request: Request) {
  try {
    if (!isTrustedOrigin(request)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const authSupabase = await createServerClient()
    const {
      data: { user },
      error: userError,
    } = await authSupabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Please sign in before leaving a review.' }, { status: 401 })
    }
    if (userError) throw userError

    const body: unknown = await request.json()
    const fields = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const tutorId = fields.tutorId
    const rating = fields.rating
    const comment = typeof fields.comment === 'string' ? fields.comment.trim() : ''
    const wouldRecommend = fields.wouldRecommend !== false

    if (
      !isUuid(tutorId) ||
      typeof rating !== 'number' ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      comment.length > COMMENT_MAX_LENGTH
    ) {
      return NextResponse.json({ error: 'Please choose a rating from 1 to 5 stars.' }, { status: 400 })
    }

    const supabase = createAdminClient()

    const { data: family, error: familyError } = await supabase
      .from('family_profiles')
      .select('parent_name')
      .eq('user_id', user.id)
      .maybeSingle<{ parent_name: string | null }>()
    if (familyError) throw familyError
    if (!family) {
      return NextResponse.json(
        { error: 'Only family accounts can leave reviews.' },
        { status: 403 }
      )
    }

    const [lessonsResult, existingResult] = await Promise.all([
      supabase
        .from('lessons')
        .select('id', { count: 'exact', head: true })
        .eq('family_id', user.id)
        .eq('tutor_id', tutorId)
        .eq('status', 'completed'),
      supabase
        .from('reviews')
        .select('id')
        .eq('family_id', user.id)
        .eq('tutor_id', tutorId)
        .limit(1),
    ])
    if (lessonsResult.error) throw lessonsResult.error
    if (existingResult.error) throw existingResult.error

    if (!lessonsResult.count) {
      return NextResponse.json(
        { error: 'You can review a tutor after a completed lesson with them.' },
        { status: 403 }
      )
    }
    if ((existingResult.data ?? []).length > 0) {
      return NextResponse.json(
        { error: 'You have already reviewed this tutor.' },
        { status: 409 }
      )
    }

    // First name and last initial, like tutors. Never the email address.
    const parentName = family.parent_name?.trim()
    const publicName = parentName ? formatPublicTutorName(parentName) : 'TutorConnect family'

    const { error: insertError } = await supabase.from('reviews').insert({
      tutor_id: tutorId,
      family_id: user.id,
      family_name: publicName,
      rating,
      comment: comment || null,
      would_recommend: wouldRecommend,
    })
    if (insertError) throw insertError

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('review submit failed', error)
    return NextResponse.json({ error: 'Could not submit your review. Please try again.' }, { status: 500 })
  }
}
