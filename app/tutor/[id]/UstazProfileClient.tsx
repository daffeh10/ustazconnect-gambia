'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Header from '@/app/components/Header'
import Footer from '@/app/components/Footer'
import VerificationBadge from '@/app/components/VerificationBadge'
import { normalizeTutorSubjects } from '@/lib/tutor-subjects'
import StarRating from '@/app/components/StarRating'
import ReviewCard from '@/app/components/ReviewCard'
import LeaveReviewForm from '@/app/components/LeaveReviewForm'
import ReportModal from '@/app/components/ReportModal'
import { createClient } from '@/lib/supabase/client'
import Avatar from '@/app/components/Avatar'
import { formatPublicTutorName, isTutorPubliclyVisible } from '@/lib/tutor-review'
import { trackFunnelEvent } from '@/lib/funnel'
import { DIASPORA_QURAN_ENABLED } from '@/lib/features'
import { formatTutorGenderLabel } from '@/lib/tutor-profile'
import { computeBookingCharge, computeTrialBookingCharge } from '@/lib/pricing'
import type { PublicTutor, PublicTutorReview } from '@/lib/tutor-listing'

type UstazProfile = PublicTutor
type ReviewRow = PublicTutorReview

const RECENT_VIEWED_KEY = 'rv_tutors'
const LEGACY_PUBLIC_TUTOR_PROFILE_SELECT =
  'id,name,location,subjects,experience_years,hourly_rate,bio,available_days,available_times,profile_photo_url,verification_status,average_rating,created_at'
const ENHANCED_PUBLIC_TUTOR_PROFILE_SELECT =
  `${LEGACY_PUBLIC_TUTOR_PROFILE_SELECT},offers_online,languages,areas_covered,age_groups,education`
const GENDER_PUBLIC_TUTOR_PROFILE_SELECT =
  `${ENHANCED_PUBLIC_TUTOR_PROFILE_SELECT},gender`
const PUBLIC_TUTOR_PROFILE_SELECT =
  `${GENDER_PUBLIC_TUTOR_PROFILE_SELECT},is_test_account`

const EXAMPLE_HOURS_PER_MONTH = 8

export default function UstazProfileClient({
  id,
  initialTutor,
  initialReviews,
  lowestPackagePrice,
  defaultLessonFormat,
}: {
  id: string
  // Rendered on the server so search engines and link previews see the profile.
  // Null only when the server lookup failed; the browser then fetches it itself.
  initialTutor: PublicTutor | null
  initialReviews: PublicTutorReview[]
  lowestPackagePrice: number | null
  defaultLessonFormat: 'in_person' | 'online'
}) {
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const [ustaz, setUstaz] = useState<UstazProfile | null>(initialTutor)
  const [isLoading, setIsLoading] = useState(!initialTutor)
  const [error, setError] = useState('')
  const [reviews, setReviews] = useState<ReviewRow[]>(initialReviews)
  const [isReviewsLoading, setIsReviewsLoading] = useState(!initialTutor)
  const [reviewsError, setReviewsError] = useState('')

  const loadReviews = useCallback(async () => {
    setIsReviewsLoading(true)
    setReviewsError('')

    try {
      const { data, error: fetchError } = await supabase
        .from('reviews')
        .select('id,family_name,rating,comment,would_recommend,tutor_response,created_at')
        .eq('tutor_id', id)
        .order('created_at', { ascending: false })

      if (fetchError) throw fetchError
      setReviews((data ?? []) as ReviewRow[])
    } catch (err) {
      console.error(err)
      setReviews([])
      setReviewsError('Could not load reviews right now.')
    } finally {
      setIsReviewsLoading(false)
    }
  }, [id, supabase])

  useEffect(() => {
    // The server already sent the profile and its reviews.
    if (initialTutor) return

    async function fetchUstaz() {
      try {
        const primaryResult = await supabase
          .from('public_tutors')
          .select(PUBLIC_TUTOR_PROFILE_SELECT)
          .eq('id', id)
          .single()
        let data = (primaryResult.data ?? null) as unknown as UstazProfile | null
        let error = primaryResult.error

        if (error) {
          const genderResult = await supabase
            .from('public_tutors')
            .select(GENDER_PUBLIC_TUTOR_PROFILE_SELECT)
            .eq('id', id)
            .single()

          data = (genderResult.data ?? null) as unknown as UstazProfile | null
          error = genderResult.error
        }

        if (error) {
          const fallbackResult = await supabase
            .from('public_tutors')
            .select(ENHANCED_PUBLIC_TUTOR_PROFILE_SELECT)
            .eq('id', id)
            .single()

          data = (fallbackResult.data ?? null) as unknown as UstazProfile | null
          error = fallbackResult.error
        }

        if (error) {
          const legacyResult = await supabase
            .from('public_tutors')
            .select(LEGACY_PUBLIC_TUTOR_PROFILE_SELECT)
            .eq('id', id)
            .single()

          data = (legacyResult.data ?? null) as unknown as UstazProfile | null
          error = legacyResult.error
        }

        if (error) throw error
        if (
          !data ||
          !isTutorPubliclyVisible({
            isTestAccount: data.is_test_account,
            verificationStatus: data.verification_status,
            createdAt: data.created_at,
          })
        ) {
          throw new Error('Tutor not found.')
        }
        setUstaz(data)
      } catch (err) {
        setError('Tutor not found.')
        console.error(err)
      } finally {
        setIsLoading(false)
      }
    }

    void fetchUstaz()
    void loadReviews()
  }, [id, initialTutor, loadReviews, supabase])

  useEffect(() => {
    if (!id || typeof window === 'undefined') return

    // Storage throws in some private-browsing modes and on corrupt values; the
    // "recently viewed" list is a convenience and must never break the profile.
    try {
      const currentIds: unknown = JSON.parse(window.localStorage.getItem(RECENT_VIEWED_KEY) || '[]')
      const normalizedIds = Array.isArray(currentIds)
        ? currentIds.filter((item): item is string => typeof item === 'string')
        : []
      const nextIds = [id, ...normalizedIds.filter((storedId) => storedId !== id)].slice(0, 5)
      window.localStorage.setItem(RECENT_VIEWED_KEY, JSON.stringify(nextIds))
    } catch (storageError) {
      console.error('Could not update recently viewed tutors', storageError)
    }
    trackFunnelEvent('tutor_profile_viewed', { tutor_id: id })
  }, [id])

  function handleBookLesson() {
    trackFunnelEvent('booking_started', { tutor_id: id })
    const formatQuery =
      DIASPORA_QURAN_ENABLED && defaultLessonFormat === 'online'
        ? '?format=online'
        : ''
    router.push(`/book/${id}${formatQuery}`)
  }

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="mx-auto max-w-4xl px-4 py-12" aria-label="Loading tutor profile">
          <div className="h-48 animate-pulse rounded-t-lg bg-emerald-100" />
          <div className="space-y-5 rounded-b-lg border border-t-0 border-gray-200 bg-white p-6">
            <div className="h-8 w-48 animate-pulse rounded bg-gray-200" />
            <div className="h-24 animate-pulse rounded bg-gray-100" />
            <div className="h-40 animate-pulse rounded bg-gray-100" />
          </div>
        </div>
      </div>
    )
  }

  // Error state
  if (error || !ustaz) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Header />
        <div className="max-w-2xl mx-auto px-4 py-12 text-center flex-1">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Tutor Not Found</h1>
          <p className="text-gray-600 mb-6">The profile you are looking for does not exist.</p>
          <Link href="/find-tutor" className="text-emerald-600 hover:text-emerald-700">
            ← Browse all tutors
          </Link>
        </div>
        <Footer />
      </div>
    )
  }

  const reviewCount = reviews.length
  const reviewAverage =
    reviewCount > 0
      ? Number((reviews.reduce((sum, review) => sum + review.rating, 0) / reviewCount).toFixed(1))
      : null
  const profileAverageRating =
    typeof ustaz.average_rating === 'number'
      ? ustaz.average_rating
      : typeof ustaz.average_rating === 'string'
        ? Number(ustaz.average_rating) || 0
        : 0
  const averageRating =
    reviewAverage ?? profileAverageRating
  const recommendationCount = reviews.filter((review) => review.would_recommend).length
  const recommendationPercent =
    reviewCount > 0 ? Math.round((recommendationCount / reviewCount) * 100) : 0
  const publicTutorName = formatPublicTutorName(ustaz.name)
  const genderLabel = formatTutorGenderLabel(ustaz.gender)
  const profileMeta = [ustaz.location, genderLabel].filter(
    (value): value is string => Boolean(value)
  )
  const firstName = publicTutorName.split(' ')[0] || 'this tutor'
  const experienceYears = ustaz.experience_years ?? 0
  const hourlyRate = ustaz.hourly_rate ?? 0
  const languages = ustaz.languages ?? []
  const areasCovered = ustaz.areas_covered ?? []
  const ageGroups = ustaz.age_groups ?? []
  // Display estimates only. The server recomputes every charge at checkout.
  const exampleMonthlyTotal = computeBookingCharge({
    hourlyRate,
    hoursPerMonth: EXAMPLE_HOURS_PER_MONTH,
  }).grandTotal
  const introSessionTotal = computeTrialBookingCharge().grandTotal

  return (
    <div className="flex min-h-screen min-w-0 flex-col bg-gray-50 pb-20 md:pb-0">
      <Header />

      <main className="mx-auto w-full min-w-0 max-w-4xl flex-1 px-4 py-8">
        {/* Back link */}
        <Link href="/find-tutor" className="text-emerald-600 hover:text-emerald-700 mb-6 inline-block">
          ← Back to all tutors
        </Link>

        <div className="min-w-0 overflow-hidden rounded-xl bg-white shadow-sm">
          {/* Profile Header Banner */}
          <div className="bg-emerald-600 px-4 py-8 sm:px-6">
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
              {/* Avatar — show uploaded photo or fall back to initial */}
              <Avatar
                name={publicTutorName}
                photoUrl={ustaz.profile_photo_url}
                size="lg"
                className="bg-white text-emerald-600"
              />
              <div className="min-w-0 text-white">
                <h1 className="break-words text-2xl font-bold sm:text-3xl">{publicTutorName}</h1>
                <div className="mt-2">
                  <VerificationBadge status={ustaz.verification_status} />
                </div>
                {DIASPORA_QURAN_ENABLED && ustaz.offers_online && (
                  <div className="mt-2">
                    <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-sm font-medium text-white">
                      Also available online
                    </span>
                  </div>
                )}
                <p className="mt-1 flex min-w-0 items-start gap-2 text-emerald-100">
                  <svg className="mt-1 h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <span className="min-w-0 break-words">{profileMeta.join(' · ')}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Profile Content */}
          <div className="p-4 sm:p-6">
            {/* Quick Info */}
            <div className="grid md:grid-cols-3 gap-4 mb-8">
              <div className="bg-gray-50 rounded-lg p-4 text-center">
                <p className="text-gray-500 text-sm">Experience</p>
                <p className="text-xl font-semibold text-gray-900">
                  {experienceYears >= 20
                    ? '20+ years'
                    : `${experienceYears} ${experienceYears === 1 ? 'year' : 'years'}`}
                </p>
              </div>
              <div className="bg-gray-50 rounded-lg p-4 text-center">
                <p className="text-gray-500 text-sm">Hourly Rate</p>
                <p className="text-xl font-semibold text-gray-900">GMD {hourlyRate.toLocaleString()}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-4 text-center">
                <p className="text-gray-500 text-sm">Subjects</p>
                <p className="text-xl font-semibold text-gray-900">
                  {normalizeTutorSubjects(ustaz.subjects).length}
                </p>
              </div>
            </div>

            <section
              aria-labelledby="booking-heading"
              className="mb-8 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5"
            >
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 id="booking-heading" className="text-lg font-semibold text-gray-900">
                    Lessons with {firstName}
                  </h2>
                  <ul className="mt-2 space-y-1 text-sm text-gray-700">
                    {hourlyRate > 0 && (
                      <li>
                        {EXAMPLE_HOURS_PER_MONTH} hours a month: about GMD{' '}
                        {exampleMonthlyTotal.toLocaleString()}, service fee included
                      </li>
                    )}
                    {lowestPackagePrice !== null && (
                      <li>Monthly packages from GMD {lowestPackagePrice.toLocaleString()}</li>
                    )}
                    <li>
                      Not sure yet? A 45-minute intro session is GMD{' '}
                      {introSessionTotal.toLocaleString()}
                    </li>
                    <li>You pay only after {firstName} accepts your request</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={handleBookLesson}
                  className="hidden min-h-12 shrink-0 items-center justify-center rounded-lg bg-emerald-600 px-6 py-3 font-semibold text-white transition hover:bg-emerald-700 md:inline-flex"
                >
                  Book Lessons
                </button>
              </div>
            </section>

            {/* Subjects */}
            <div className="mb-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-3">Subjects Taught</h2>
              <div className="flex flex-wrap gap-2">
                {normalizeTutorSubjects(ustaz.subjects).map((subject) => (
                  <span
                    key={subject}
                    className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full"
                  >
                    {subject}
                  </span>
                ))}
              </div>
            </div>

            {/* "Other" is a form fallback, not information a parent can use. */}
            {ustaz.education?.trim() && ustaz.education.trim() !== 'Other' && (
              <div className="mb-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-3">Education</h2>
                <p className="text-gray-700">{ustaz.education}</p>
              </div>
            )}

            {languages.length > 0 && (
              <div className="mb-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-3">Languages</h2>
                <div className="flex flex-wrap gap-2">
                  {languages.map((item) => (
                    <span key={item} className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full">
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {areasCovered.length > 0 && (
              <div className="mb-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-3">Areas Covered</h2>
                <div className="flex flex-wrap gap-2">
                  {areasCovered.map((item) => (
                    <span key={item} className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full">
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {ageGroups.length > 0 && (
              <div className="mb-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-3">Age Groups</h2>
                <div className="flex flex-wrap gap-2">
                  {ageGroups.map((item) => (
                    <span key={item} className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full">
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Available Days */}
            {ustaz.available_days && ustaz.available_days.length > 0 && (
              <div className="mb-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-3">Available Days</h2>
                <div className="flex flex-wrap gap-2">
                  {ustaz.available_days.map((day) => (
                    <span
                      key={day}
                      className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full"
                    >
                      {day}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Available Times */}
            {ustaz.available_times && ustaz.available_times.length > 0 && (
              <div className="mb-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-3">Available Times</h2>
                <div className="flex flex-wrap gap-2">
                  {ustaz.available_times.map((slot) => (
                    <span
                      key={slot}
                      className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full"
                    >
                      {slot}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Bio */}
            {ustaz.bio && (
              <div className="mb-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-3">About</h2>
                <p className="text-gray-600 whitespace-pre-wrap">{ustaz.bio}</p>
              </div>
            )}

            <section className="mb-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-2">Reviews</h2>
              {reviewCount > 0 && (
                <>
                  <div className="flex items-center gap-3">
                    <StarRating rating={averageRating} />
                    <p className="text-sm text-gray-600">
                      ({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})
                    </p>
                  </div>
                  <p className="text-sm text-gray-600 mt-2">
                    {recommendationPercent}% would recommend
                  </p>
                </>
              )}

              <div className="mt-4 space-y-4">
                {isReviewsLoading ? (
                  <div className="space-y-3" aria-label="Loading reviews">
                    <div className="h-20 animate-pulse rounded-lg bg-gray-100" />
                    <div className="h-20 animate-pulse rounded-lg bg-gray-100" />
                  </div>
                ) : reviewsError ? (
                  <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                    {reviewsError}
                  </div>
                ) : reviewCount > 0 ? (
                  reviews.map((review) => (
                    <ReviewCard
                      key={review.id}
                      familyName={review.family_name}
                      rating={review.rating}
                      comment={review.comment}
                      wouldRecommend={review.would_recommend}
                      tutorResponse={review.tutor_response}
                      createdAt={review.created_at}
                    />
                  ))
                ) : null}
              </div>

              <div className="mt-6">
                <LeaveReviewForm
                  tutorId={ustaz.id}
                  tutorName={publicTutorName}
                  onSubmitted={() => {
                    void loadReviews()
                  }}
                />
              </div>
            </section>

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleBookLesson}
                className="block min-h-12 w-full rounded-lg bg-emerald-600 py-3 text-center font-semibold text-white transition hover:bg-emerald-700"
              >
                Book Lessons with {firstName}
              </button>
            </div>

            <ReportModal tutorId={ustaz.id} tutorName={publicTutorName} />
          </div>
        </div>
      </main>

      <Footer />

      {/* Phones: the booking button stays in reach however far a parent scrolls. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white px-4 py-3 shadow-lg md:hidden">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-gray-900">GMD {hourlyRate.toLocaleString()}/hour</p>
            <p className="truncate text-xs text-gray-500">
              Intro session GMD {introSessionTotal.toLocaleString()}
            </p>
          </div>
          <button
            type="button"
            onClick={handleBookLesson}
            className="min-h-12 shrink-0 rounded-lg bg-emerald-600 px-6 py-3 font-semibold text-white transition hover:bg-emerald-700"
          >
            Book Lessons
          </button>
        </div>
      </div>
    </div>
  )
}
