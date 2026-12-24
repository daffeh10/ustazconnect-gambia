// Server-only loaders for the public tutor listing. Everything reads the
// `public_tutors` view, which is where Postgres enforces who may be listed.

import { unstable_cache } from 'next/cache'
import { createClient } from '@supabase/supabase-js'
import { isTutorPubliclyVisible } from '@/lib/tutor-review'
import type { PublicTutorRequest } from '@/lib/tutor-requests'
import {
  PUBLIC_TUTOR_COLUMNS,
  type PublicTutor,
  type PublicTutorReview,
} from '@/lib/tutor-listing'

const LISTING_CACHE_SECONDS = 3600

// The public anon key on purpose, not the service role: these pages must show
// exactly what row-level security lets any visitor's browser read, no more.
function createPublicClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !anonKey) {
    throw new Error('Missing public Supabase environment variables.')
  }

  return createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

function isListed(tutor: PublicTutor) {
  return isTutorPubliclyVisible({
    isTestAccount: tutor.is_test_account,
    verificationStatus: tutor.verification_status,
    createdAt: tutor.created_at,
  })
}

async function fetchPublicTutors(): Promise<PublicTutor[]> {
  const supabase = createPublicClient()
  const { data, error } = await supabase
    .from('public_tutors')
    .select(PUBLIC_TUTOR_COLUMNS)
    .eq('is_test_account', false)
    .order('created_at', { ascending: false })

  if (error) throw error

  const tutors = ((data ?? []) as unknown as PublicTutor[]).filter(isListed)
  if (tutors.length === 0) return []

  const { data: reviewRows, error: reviewError } = await supabase
    .from('reviews')
    .select('tutor_id,rating')
    .in(
      'tutor_id',
      tutors.map((tutor) => tutor.id)
    )

  // Reviews are decoration on a listing; never lose the listing over them.
  if (reviewError) {
    console.error('public tutor reviews failed to load', reviewError)
    return tutors.map((tutor) => ({ ...tutor, review_count: 0 }))
  }

  const totals = new Map<string, { sum: number; count: number }>()
  for (const row of (reviewRows ?? []) as { tutor_id: string; rating: number | string }[]) {
    const rating = Number(row.rating)
    if (!row.tutor_id || !Number.isFinite(rating)) continue
    const current = totals.get(row.tutor_id) ?? { sum: 0, count: 0 }
    totals.set(row.tutor_id, { sum: current.sum + rating, count: current.count + 1 })
  }

  return tutors.map((tutor) => {
    const stats = totals.get(tutor.id)
    return stats
      ? {
          ...tutor,
          review_count: stats.count,
          average_rating: Number((stats.sum / stats.count).toFixed(1)),
        }
      : { ...tutor, review_count: 0 }
  })
}

/** Fresh listing for pages rendered per request. Null means the lookup failed. */
export async function loadPublicTutors(): Promise<PublicTutor[] | null> {
  try {
    return await fetchPublicTutors()
  } catch (error) {
    console.error('public tutors failed to load', error)
    return null
  }
}

const fetchPublicTutorsCached = unstable_cache(fetchPublicTutors, ['public-tutors-listing'], {
  revalidate: LISTING_CACHE_SECONDS,
})

/**
 * Hourly-cached listing for the sitemap and the subject-and-area pages, which
 * would otherwise run the same query hundreds of times in one build. A failed
 * lookup throws inside the cache, so an outage is never stored as "no tutors".
 */
export async function loadPublicTutorsCached(): Promise<PublicTutor[] | null> {
  try {
    return await fetchPublicTutorsCached()
  } catch (error) {
    console.error('cached public tutors failed to load', error)
    return null
  }
}

export interface PublicTutorProfileData {
  tutor: PublicTutor | null
  reviews: PublicTutorReview[]
  lowestPackagePrice: number | null
  // Distinguishes "this tutor is hidden" from "the lookup itself failed", so a
  // transient database error never 404s a real tutor's profile.
  lookupFailed: boolean
}

export async function loadPublicTutorProfile(id: string): Promise<PublicTutorProfileData> {
  try {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('public_tutors')
      .select(PUBLIC_TUTOR_COLUMNS)
      .eq('id', id)
      .maybeSingle()

    if (error) throw error

    const tutor = (data ?? null) as unknown as PublicTutor | null
    if (!tutor || !isListed(tutor)) {
      return { tutor: null, reviews: [], lowestPackagePrice: null, lookupFailed: false }
    }

    const [reviewsResult, packagesResult] = await Promise.all([
      supabase
        .from('reviews')
        .select('id,family_name,rating,comment,would_recommend,tutor_response,created_at')
        .eq('tutor_id', id)
        .order('created_at', { ascending: false }),
      supabase
        .from('public_tutor_packages')
        .select('monthly_price')
        .eq('tutor_id', id)
        .order('monthly_price', { ascending: true })
        .limit(1),
    ])

    if (reviewsResult.error) console.error('tutor reviews failed to load', reviewsResult.error)
    if (packagesResult.error) console.error('tutor packages failed to load', packagesResult.error)

    const lowestPackage = (packagesResult.data ?? [])[0] as { monthly_price: number | null } | undefined
    const lowestPackagePrice = Number(lowestPackage?.monthly_price)

    return {
      tutor,
      reviews: (reviewsResult.data ?? []) as PublicTutorReview[],
      lowestPackagePrice:
        Number.isFinite(lowestPackagePrice) && lowestPackagePrice > 0 ? lowestPackagePrice : null,
      lookupFailed: false,
    }
  } catch (error) {
    console.error('tutor profile lookup failed', error)
    return { tutor: null, reviews: [], lowestPackagePrice: null, lookupFailed: true }
  }
}

/**
 * Open requests on the public board, newest first. Read through the
 * public_tutor_requests view with the anon key, so the database decides what a
 * visitor may see. Null means the lookup failed, as opposed to an empty board.
 */
export async function loadPublicTutorRequests(): Promise<PublicTutorRequest[] | null> {
  try {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('public_tutor_requests')
      .select('id,subject,location,public_note,published_at')
      .order('published_at', { ascending: false })
      .limit(100)

    if (error) throw error
    return (data ?? []) as PublicTutorRequest[]
  } catch (error) {
    console.error('public tutor requests failed to load', error)
    return null
  }
}
