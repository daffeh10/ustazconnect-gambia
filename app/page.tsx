import type { Metadata } from 'next'
import Link from 'next/link'
import Header from './components/Header'
import Footer from './components/Footer'
import JsonLd from './components/JsonLd'
import MarketplaceSearch from './components/MarketplaceSearch'
import TutorCard from './components/TutorCard'
import { organizationJsonLd, websiteJsonLd } from '@/lib/seo'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  compareHomepageTutors,
  HOMEPAGE_TUTOR_COUNT,
  HOMEPAGE_TUTOR_POOL_SIZE,
} from '@/lib/tutor-ranking'

export const metadata: Metadata = {
  alternates: { canonical: '/' },
}

export const dynamic = 'force-dynamic'

interface HomepageTutor {
  id: string
  created_at: string | null
  name: string
  location: string | null
  subjects: string[] | null
  hourly_rate: number | null
  profile_photo_url: string | null
  verification_status: string | null
  gender?: string | null
}

interface TutorReview {
  tutor_id: string
  rating: number
}

interface TutorWithReviews extends HomepageTutor {
  reviewCount: number
  reviewAverage: number | null
}

const LEGACY_HOMEPAGE_TUTOR_SELECT =
  'id,name,location,subjects,hourly_rate,profile_photo_url,verification_status,created_at'
const ENHANCED_HOMEPAGE_TUTOR_SELECT = `${LEGACY_HOMEPAGE_TUTOR_SELECT},gender`
const PUBLIC_HOMEPAGE_TUTOR_SELECT = `${ENHANCED_HOMEPAGE_TUTOR_SELECT},is_test_account`

async function loadHomepageTutors(): Promise<TutorWithReviews[]> {
  try {
    const supabase = createAdminClient()
    const primaryResult = await supabase
      .from('public_tutors')
      .select(PUBLIC_HOMEPAGE_TUTOR_SELECT)
      .eq('is_test_account', false)
      .order('created_at', { ascending: false })
      .limit(HOMEPAGE_TUTOR_POOL_SIZE)
    let tutorRows = (primaryResult.data ?? null) as HomepageTutor[] | null
    let tutorError = primaryResult.error

    if (tutorError) {
      const enhancedResult = await supabase
        .from('public_tutors')
        .select(ENHANCED_HOMEPAGE_TUTOR_SELECT)
        .order('created_at', { ascending: false })
        .limit(HOMEPAGE_TUTOR_POOL_SIZE)

      tutorRows = (enhancedResult.data ?? null) as HomepageTutor[] | null
      tutorError = enhancedResult.error
    }

    if (tutorError) {
      const fallbackResult = await supabase
        .from('public_tutors')
        .select(LEGACY_HOMEPAGE_TUTOR_SELECT)
        .order('created_at', { ascending: false })
        .limit(HOMEPAGE_TUTOR_POOL_SIZE)

      tutorRows = (fallbackResult.data ?? null) as HomepageTutor[] | null
      tutorError = fallbackResult.error
    }

    if (tutorError) throw tutorError

    const tutors = (tutorRows ?? []) as HomepageTutor[]
    if (tutors.length === 0) return []

    const { data: reviewRows, error: reviewError } = await supabase
      .from('reviews')
      .select('tutor_id,rating')
      .in(
        'tutor_id',
        tutors.map((tutor) => tutor.id)
      )

    if (reviewError) {
      console.error('Homepage reviews failed to load', reviewError)
    }

    const reviews = (reviewRows ?? []) as TutorReview[]

    const scoredTutors = tutors.map((tutor) => {
      const tutorReviews = reviews.filter((review) => review.tutor_id === tutor.id)
      const reviewAverage =
        tutorReviews.length > 0
          ? tutorReviews.reduce((sum, review) => sum + Number(review.rating), 0) /
            tutorReviews.length
          : null

      return {
        ...tutor,
        reviewCount: tutorReviews.length,
        reviewAverage,
      }
    })

    return scoredTutors.sort(compareHomepageTutors).slice(0, HOMEPAGE_TUTOR_COUNT)
  } catch (error) {
    console.error('Homepage tutors failed to load', error)
    return []
  }
}

export default async function Home() {
  const tutors = await loadHomepageTutors()

  return (
    <div className="min-h-screen bg-white">
      {/* Invisible to visitors: tells search engines the site's name and spellings. */}
      <JsonLd data={[organizationJsonLd(), websiteJsonLd()]} />
      <Header />

      <main>
        <section className="border-b border-emerald-100 bg-emerald-50">
          <div className="mx-auto max-w-6xl px-4 pb-12 pt-10 text-center md:pb-14 md:pt-14">
            <p className="mb-3 text-sm font-semibold uppercase text-emerald-700">
              TutorConnect Gambia
            </p>
            <h1 className="mx-auto max-w-4xl text-3xl font-bold text-gray-950 md:text-5xl">
              Find the right tutor in The Gambia
            </h1>
            <p className="mx-auto mb-8 mt-4 max-w-3xl text-lg text-gray-600">
              Find tutors for Quran Reading with Tajweed, General Mathematics,
              Physics, English Language, WASSCE, Cambridge IGCSE, and more. Compare
              by subject, area, price, availability, and review level.
            </p>
            <MarketplaceSearch />
            <Link
              href="/register"
              className="mt-5 inline-flex min-h-12 items-center font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Want to teach? See how it works for tutors
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 md:py-12">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-gray-950">Tutors you can browse now</h2>
              <p className="mt-1 text-gray-600">
                Open a profile to compare the details that matter to you.
              </p>
            </div>
            <Link
              href="/find-tutor"
              className="hidden font-semibold text-emerald-700 hover:text-emerald-800 sm:block"
            >
              View all tutors
            </Link>
          </div>

          {tutors.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {tutors.map((tutor) => (
                <TutorCard
                  key={tutor.id}
                  tutor={{
                    ...tutor,
                    review_count: tutor.reviewCount,
                    average_rating: tutor.reviewAverage,
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="border-y border-gray-200 py-8 text-gray-600">
              Tutor profiles are being updated. You can still search the full directory.
            </div>
          )}

          <Link
            href="/find-tutor"
            className="mt-5 flex min-h-12 items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-3 font-semibold text-gray-800 sm:hidden"
          >
            View All Tutors
          </Link>
        </section>

        <section className="bg-emerald-700">
          <div className="mx-auto max-w-4xl px-4 py-12 text-center text-white md:py-14">
            <h2 className="text-2xl font-bold">Teach through TutorConnect Gambia</h2>
            <p className="mx-auto mt-4 max-w-2xl text-emerald-50">
              Set your own price, choose where you teach, and keep 95% of every
              lesson. Families pay before lessons begin, so you never chase a fee.
              Joining is free.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/register/tutor"
                className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-white px-6 py-3 font-semibold text-emerald-800 hover:bg-emerald-50 sm:w-auto"
              >
                Create Tutor Account
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-12 w-full items-center justify-center rounded-lg border border-emerald-200 px-6 py-3 font-semibold text-white hover:bg-emerald-600 sm:w-auto"
              >
                How Teaching Works
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
