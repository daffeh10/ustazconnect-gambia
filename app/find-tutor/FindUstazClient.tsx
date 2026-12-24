'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  getNearbyArea,
  matchesLocationSearch,
  servesAnyLocation,
} from '@/lib/location-search'
import { matchesSubjectSearch } from '@/lib/subject-search'
import { formatPublicTutorName, isTutorPubliclyVisible } from '@/lib/tutor-review'
import { comparePublicTutors, type PublicTutor } from '@/lib/tutor-listing'
import Link from 'next/link'
import Header from '@/app/components/Header'
import Footer from '@/app/components/Footer'
import VerificationBadge from '@/app/components/VerificationBadge'
import StarRating from '@/app/components/StarRating'
import Avatar from '@/app/components/Avatar'
import SearchableLocationInput from '@/app/components/SearchableLocationInput'
import SearchableSubjectInput from '@/app/components/SearchableSubjectInput'
import TutorCard from '@/app/components/TutorCard'
import TutorRequestForm from '@/app/components/TutorRequestForm'
import { DIASPORA_QURAN_ENABLED } from '@/lib/features'
import {
  normalizeTutorSubject,
  normalizeTutorSubjects,
} from '@/lib/tutor-subjects'
import {
  formatTutorGenderLabel,
  normalizeTutorGender,
  type TutorGender,
} from '@/lib/tutor-profile'

type UstazProfile = PublicTutor

const RECENT_VIEWED_KEY = 'rv_tutors'
const NEARBY_TUTOR_LIMIT = 6
const supabase = createClient()
const LEGACY_PUBLIC_TUTOR_SELECT =
  'id,name,location,subjects,experience_years,hourly_rate,bio,available_days,profile_photo_url,offers_online,verification_status,average_rating,created_at'
const ENHANCED_PUBLIC_TUTOR_SELECT =
  `${LEGACY_PUBLIC_TUTOR_SELECT},languages`
const GENDER_PUBLIC_TUTOR_SELECT = `${ENHANCED_PUBLIC_TUTOR_SELECT},gender`
const PUBLIC_TUTOR_SELECT = `${GENDER_PUBLIC_TUTOR_SELECT},is_test_account`

interface FindUstazClientProps {
  // Rendered on the server so search engines see the listing. Null only when
  // the server lookup failed; the browser then fetches the list itself.
  initialTutors: PublicTutor[] | null
}

// ─── Inner component (reads URL search params) ────────────────────────────────
function FindUstazInner({ initialTutors }: FindUstazClientProps) {
  const searchParams = useSearchParams()

  // If the homepage passed a location in the URL (e.g. ?location=Bakau),
  // we use that as the starting value. Otherwise start empty = show all.
  const initialLocation = searchParams.get('location') || ''
  const initialSubject = searchParams.get('subject') || ''
  const initialGender = normalizeTutorGender(searchParams.get('gender')) || ''
  const initialOnlineOnly =
    DIASPORA_QURAN_ENABLED && searchParams.get('online') === '1'
  const parsedInitialMaxRate = Number(searchParams.get('maxRate'))
  const initialMaxRate =
    Number.isFinite(parsedInitialMaxRate) &&
    parsedInitialMaxRate >= 50 &&
    parsedInitialMaxRate <= 500
      ? parsedInitialMaxRate
      : 500

  const [ustazs, setUstazs] = useState<UstazProfile[]>(initialTutors ?? [])
  const [isLoading, setIsLoading] = useState(initialTutors === null)
  const [error, setError] = useState('')

  const [locationFilter, setLocationFilter] = useState(initialLocation)
  const [subjectFilter, setSubjectFilter] = useState(initialSubject)
  const [genderFilter, setGenderFilter] = useState<TutorGender | ''>(initialGender)
  const [maxRate, setMaxRate] = useState(initialMaxRate)
  const [onlineOnly, setOnlineOnly] = useState(initialOnlineOnly)
  const [recentTutors, setRecentTutors] = useState<UstazProfile[]>([])

  // ── Step 1: fetch ALL tutors from Supabase once ───────────────────────────
  useEffect(() => {
    if (initialTutors !== null) return

    async function fetchUstazs() {
      try {
        const primaryResult = await supabase
          .from('public_tutors')
          .select(PUBLIC_TUTOR_SELECT)
          .eq('is_test_account', false)
          .order('created_at', { ascending: false })
        let data = (primaryResult.data ?? null) as unknown as UstazProfile[] | null
        let error = primaryResult.error

        if (error) {
          const genderResult = await supabase
            .from('public_tutors')
            .select(GENDER_PUBLIC_TUTOR_SELECT)
            .order('created_at', { ascending: false })

          data = (genderResult.data ?? null) as unknown as UstazProfile[] | null
          error = genderResult.error
        }

        if (error) {
          const fallbackResult = await supabase
            .from('public_tutors')
            .select(ENHANCED_PUBLIC_TUTOR_SELECT)
            .order('created_at', { ascending: false })

          data = (fallbackResult.data ?? null) as unknown as UstazProfile[] | null
          error = fallbackResult.error
        }

        if (error) {
          const legacyResult = await supabase
            .from('public_tutors')
            .select(LEGACY_PUBLIC_TUTOR_SELECT)
            .order('created_at', { ascending: false })

          data = (legacyResult.data ?? null) as unknown as UstazProfile[] | null
          error = legacyResult.error
        }

        if (error) throw error

        const tutors = ((data || []) as unknown as UstazProfile[]).filter((tutor) =>
          isTutorPubliclyVisible({
            isTestAccount: tutor.is_test_account,
            verificationStatus: tutor.verification_status,
            createdAt: tutor.created_at,
          })
        )
        const { data: reviewsData, error: reviewsError } = await supabase
          .from('reviews')
          .select('tutor_id,rating')

        if (reviewsError) {
          // Keep search usable even if reviews table/policies are not ready yet.
          setUstazs(tutors)
          return
        }

        const ratingTotals = new Map<string, { sum: number; count: number }>()
        for (const row of reviewsData || []) {
          const tutorId = typeof row.tutor_id === 'string' ? row.tutor_id : ''
          const rating = typeof row.rating === 'number' ? row.rating : Number(row.rating)
          if (!tutorId || !Number.isFinite(rating)) continue

          const existing = ratingTotals.get(tutorId)
          if (existing) {
            existing.sum += rating
            existing.count += 1
          } else {
            ratingTotals.set(tutorId, { sum: rating, count: 1 })
          }
        }

        const enrichedTutors = tutors.map((tutor) => {
          const stats = ratingTotals.get(tutor.id)
          if (!stats || stats.count === 0) {
            return {
              ...tutor,
              review_count: 0,
            }
          }

          return {
            ...tutor,
            average_rating: Number((stats.sum / stats.count).toFixed(1)),
            review_count: stats.count,
          }
        })

        setUstazs(enrichedTutors)
      } catch (err) {
        setError('Failed to load tutors. Please try again.')
        console.error(err)
      } finally {
        setIsLoading(false)
      }
    }

    void fetchUstazs()
  }, [initialTutors])

  useEffect(() => {
    const params = new URLSearchParams()
    if (locationFilter.trim()) params.set('location', locationFilter.trim())
    if (subjectFilter.trim()) params.set('subject', subjectFilter.trim())
    if (genderFilter) params.set('gender', genderFilter)
    if (maxRate < 500) params.set('maxRate', String(maxRate))
    if (onlineOnly) params.set('online', '1')

    const query = params.toString()
    window.history.replaceState({}, '', query ? `/find-tutor?${query}` : '/find-tutor')
  }, [genderFilter, locationFilter, maxRate, onlineOnly, subjectFilter])

  useEffect(() => {
    async function loadRecentTutors() {
      if (typeof window === 'undefined') return

      // Storage throws in some private-browsing modes and on corrupt values.
      let storedIds: string[] = []
      try {
        const parsedIds: unknown = JSON.parse(window.localStorage.getItem(RECENT_VIEWED_KEY) || '[]')
        if (Array.isArray(parsedIds)) {
          storedIds = parsedIds.filter((item): item is string => typeof item === 'string')
        }
      } catch (storageError) {
        console.error('Could not read recently viewed tutors', storageError)
      }

      if (storedIds.length === 0) {
        setRecentTutors([])
        return
      }

      try {
        const primaryResult = await supabase
          .from('public_tutors')
          .select(PUBLIC_TUTOR_SELECT)
          .eq('is_test_account', false)
          .in('id', storedIds)
        let data = (primaryResult.data ?? null) as unknown as UstazProfile[] | null
        let error = primaryResult.error

        if (error) {
          const fallbackResult = await supabase
            .from('public_tutors')
            .select(ENHANCED_PUBLIC_TUTOR_SELECT)
            .in('id', storedIds)

          data = (fallbackResult.data ?? null) as unknown as UstazProfile[] | null
          error = fallbackResult.error
        }

        if (error) {
          const legacyResult = await supabase
            .from('public_tutors')
            .select(LEGACY_PUBLIC_TUTOR_SELECT)
            .in('id', storedIds)

          data = (legacyResult.data ?? null) as unknown as UstazProfile[] | null
          error = legacyResult.error
        }

        if (error) throw error

        const tutors = ((data || []) as unknown as UstazProfile[]).filter((tutor) =>
          isTutorPubliclyVisible({
            isTestAccount: tutor.is_test_account,
            verificationStatus: tutor.verification_status,
            createdAt: tutor.created_at,
          })
        )
        const orderedTutors = storedIds
          .map((id) => tutors.find((tutor) => tutor.id === id))
          .filter((tutor): tutor is UstazProfile => Boolean(tutor))
        setRecentTutors(orderedTutors)
      } catch (err) {
        console.error(err)
        setRecentTutors([])
      }
    }

    void loadRecentTutors()
  }, [])

  // ── Step 2: filter the already-fetched list whenever a filter changes ─────
  // We compute filteredUstazs directly here — no separate useState needed.
  // React re-renders automatically whenever ustazs, locationFilter, or
  // subjectFilter changes, so this always stays up to date.
  // A tutor based elsewhere still counts if they travel to the searched area.
  const matchesLocationFilter = (tutor: UstazProfile) =>
    matchesLocationSearch(tutor.location, locationFilter) ||
    (tutor.areas_covered || []).some((area) => matchesLocationSearch(area, locationFilter))

  // Every filter except the area, so "nearby" can relax only that one.
  const matchesOtherFilters = (tutor: UstazProfile) => {
    const subjectMatch = matchesSubjectSearch(tutor.subjects, subjectFilter)
    const rateMatch = maxRate >= 500 || (tutor.hourly_rate || 0) <= maxRate
    const onlineMatch = !onlineOnly || Boolean(tutor.offers_online)
    const genderMatch =
      !genderFilter || normalizeTutorGender(tutor.gender) === genderFilter

    return subjectMatch && rateMatch && onlineMatch && genderMatch
  }

  const filteredUstazs = ustazs.filter(
    (tutor) => matchesLocationFilter(tutor) && matchesOtherFilters(tutor)
  ).sort((firstTutor, secondTutor) => {
    const normalizedSubject = normalizeTutorSubject(subjectFilter).toLowerCase()
    const normalizedLocation = locationFilter.trim().toLowerCase()
    const exactSubjectScore = (tutor: UstazProfile) =>
      normalizedSubject &&
      (tutor.subjects || []).some(
        (subject) => normalizeTutorSubject(subject).toLowerCase() === normalizedSubject
      )
        ? 1
        : 0
    const exactLocationScore = (tutor: UstazProfile) =>
      normalizedLocation && (tutor.location || '').toLowerCase() === normalizedLocation ? 1 : 0

    return (
      exactSubjectScore(secondTutor) - exactSubjectScore(firstTutor) ||
      exactLocationScore(secondTutor) - exactLocationScore(firstTutor) ||
      comparePublicTutors(firstTutor, secondTutor)
    )
  })

  // When nobody teaches in the exact area, offer tutors who match everything
  // else: first the same region, then anywhere, because many tutors travel.
  const searchedArea = locationFilter.trim()
  const shouldSuggestNearby = filteredUstazs.length === 0 && searchedArea.length > 0
  const nearbyArea = shouldSuggestNearby ? getNearbyArea(searchedArea) : null
  const otherAreaTutors = shouldSuggestNearby
    ? ustazs.filter(matchesOtherFilters).sort(comparePublicTutors)
    : []
  const sameRegionTutors = nearbyArea
    ? otherAreaTutors.filter((tutor) => servesAnyLocation(tutor, nearbyArea.locations))
    : []
  const suggestedTutors = (sameRegionTutors.length > 0 ? sameRegionTutors : otherAreaTutors).slice(
    0,
    NEARBY_TUTOR_LIMIT
  )
  const subjectLabel = subjectFilter.trim() ? `${normalizeTutorSubject(subjectFilter.trim())} ` : ''
  const suggestionHeading =
    sameRegionTutors.length > 0 && nearbyArea
      ? `${subjectLabel}tutors who teach in ${nearbyArea.region}`
      : `${subjectLabel}tutors in other areas`

  function parseAverageRating(value: number | string | null | undefined) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0
    if (typeof value === 'string') {
      const parsed = Number(value)
      return Number.isFinite(parsed) ? parsed : 0
    }
    return 0
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex min-h-screen min-w-0 flex-col bg-gray-50">
      <Header />

      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Find a Tutor</h1>
        <p className="text-gray-600 mb-8">
          Compare tutors by subject, area, price, availability, lesson format, and review level.
        </p>

        {recentTutors.length > 0 && (
          <section className="mb-8">
            <h2 className="text-sm font-medium text-gray-600 mb-3">Recently viewed</h2>
            <div className="flex max-w-full gap-3 overflow-x-auto overscroll-x-contain pb-2">
              {recentTutors.map((tutor) => {
                const genderLabel = formatTutorGenderLabel(tutor.gender)

                return (
                  <div
                    key={tutor.id}
                    className="w-48 shrink-0 bg-white border border-gray-200 rounded-xl p-3"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar
                        name={formatPublicTutorName(tutor.name)}
                        photoUrl={tutor.profile_photo_url}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 truncate">
                          {formatPublicTutorName(tutor.name)}
                        </p>
                        <p className="truncate text-sm text-gray-500">{tutor.location}</p>
                        {genderLabel && (
                          <p className="truncate text-sm font-medium text-gray-600">
                            {genderLabel}
                          </p>
                        )}
                      </div>
                    </div>
                    <p className="text-sm text-gray-600 mt-3">
                      GMD {tutor.hourly_rate?.toLocaleString() || '0'}/hour
                    </p>
                    <Link
                      href={`/tutor/${tutor.id}`}
                      className="mt-3 inline-flex min-h-12 items-center text-sm font-medium text-emerald-600 hover:text-emerald-700"
                    >
                      View profile
                    </Link>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* ── Filter bar ── */}
        <div className="bg-white rounded-xl shadow-sm p-4 mb-8">
          <div
            className={
              DIASPORA_QURAN_ENABLED
                ? 'grid gap-4 md:grid-cols-2 lg:grid-cols-5'
                : 'grid gap-4 md:grid-cols-2 lg:grid-cols-4'
            }
          >

            {/* Location search */}
            <div>
              <SearchableLocationInput
                label="Location"
                value={locationFilter}
                onChange={setLocationFilter}
                placeholder="Search by town or area"
              />
            </div>

            {/* Subject search */}
            <div>
              <SearchableSubjectInput
                label="Subject"
                value={subjectFilter}
                onChange={setSubjectFilter}
                placeholder="Subject or exam"
              />
            </div>

            <div>
              <label htmlFor="gender-filter" className="mb-1 block text-sm font-medium text-gray-700">
                Tutor gender
              </label>
              <select
                id="gender-filter"
                value={genderFilter}
                onChange={(event) =>
                  setGenderFilter(normalizeTutorGender(event.target.value) || '')
                }
                className="min-h-12 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Any gender</option>
                <option value="Female">Female tutors</option>
                <option value="Male">Male tutors</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Max hourly rate
              </label>
              <input
                type="range"
                min={50}
                max={500}
                step={50}
                value={maxRate}
                onChange={(e) => setMaxRate(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
              <p className="text-sm text-gray-500 mt-2">
                {maxRate >= 500 ? 'Any rate' : `Up to GMD ${maxRate.toLocaleString()}`}
              </p>
            </div>

            {DIASPORA_QURAN_ENABLED && (
              <div className="flex items-end">
                <label className="flex w-full items-center justify-between rounded-lg border border-gray-300 px-4 py-3">
                  <span className="text-sm font-medium text-gray-700">Online available</span>
                  <input
                    type="checkbox"
                    checked={onlineOnly}
                    onChange={(e) => setOnlineOnly(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Clear button — only appears when a filter is active */}
          {(locationFilter || subjectFilter || genderFilter || maxRate < 500 || onlineOnly) && (
            <div className="mt-3 flex justify-end">
              <button
                onClick={() => {
                  setLocationFilter('')
                  setSubjectFilter('')
                  setGenderFilter('')
                  setMaxRate(500)
                  setOnlineOnly(false)
                }}
                className="inline-flex min-h-12 items-center text-sm text-emerald-600 hover:underline"
              >
                Clear all filters
              </button>
            </div>
          )}
        </div>

        {/* ── Loading ── */}
        {isLoading && (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3" aria-label="Loading tutors">
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div key={item} className="h-80 animate-pulse rounded-lg border border-gray-200 bg-white" />
            ))}
          </div>
        )}

        {/* ── Error ── */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-6">
            {error}
          </div>
        )}

        {/* ── Result count ── */}
        {!isLoading && !error && (
          <p className="text-gray-600 mb-4">
            Showing {filteredUstazs.length}{' '}
            {filteredUstazs.length === 1 ? 'tutor' : 'tutors'}
            {locationFilter && ` matching "${locationFilter.trim()}"`}
            {subjectFilter && ` for "${subjectFilter.trim()}"`}
            {genderFilter && ` · ${genderFilter} tutors`}
            {onlineOnly && ' with online lessons available'}
          </p>
        )}

        {/* ── No results ── */}
        {!isLoading && !error && filteredUstazs.length === 0 && (
          <div className="mx-auto max-w-2xl space-y-4">
            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <p className="text-gray-700">
                {suggestedTutors.length === 0
                  ? 'No tutor matches all of these filters yet. Remove a filter or try a nearby area, or leave your number below and we will look for one.'
                  : sameRegionTutors.length > 0 && nearbyArea
                    ? `No tutor in ${searchedArea} matches yet, but the tutors below teach in ${nearbyArea.region}. Or leave your number and we will look for one in ${searchedArea}.`
                    : `No tutor in ${searchedArea} matches yet. The tutors below teach in other areas, and some travel. Or leave your number and we will look for one in ${searchedArea}.`}
              </p>
              <button
                onClick={() => {
                  setLocationFilter('')
                  setSubjectFilter('')
                  setGenderFilter('')
                  setMaxRate(500)
                  setOnlineOnly(false)
                }}
                className="mt-4 inline-flex min-h-12 items-center rounded-lg border border-gray-300 bg-white px-5 py-3 font-semibold text-gray-800 hover:bg-gray-50"
              >
                Clear Filters
              </button>
            </div>
            {suggestedTutors.length > 0 && (
              <section aria-labelledby="nearby-tutors-heading" className="pt-2">
                <h2 id="nearby-tutors-heading" className="text-xl font-bold text-gray-900">
                  {suggestionHeading}
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  Open a profile to see every area the tutor travels to.
                </p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {suggestedTutors.map((tutor) => (
                    <TutorCard key={tutor.id} tutor={tutor} />
                  ))}
                </div>
              </section>
            )}
            <TutorRequestForm
              // Remount when the search changes so the form picks up the new terms.
              key={`${subjectFilter}|${locationFilter}`}
              defaultSubject={subjectFilter.trim()}
              defaultLocation={locationFilter.trim()}
              source="/find-tutor (no results)"
            />
          </div>
        )}

        {/* ── Tutor cards ── */}
        {!isLoading && !error && filteredUstazs.length > 0 && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredUstazs.map((ustaz) => {
              const displaySubjects = normalizeTutorSubjects(ustaz.subjects)
              const genderLabel = formatTutorGenderLabel(ustaz.gender)
              const tutorMeta = [ustaz.location, genderLabel].filter(
                (value): value is string => Boolean(value)
              )

              return (
                <div
                  key={ustaz.id}
                  className="min-w-0 rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition hover:shadow-md sm:p-6"
                >
                {/* Avatar — show photo or initial */}
                <div className="mb-4 flex min-w-0 items-start gap-4">
                  <Avatar
                    name={formatPublicTutorName(ustaz.name)}
                    photoUrl={ustaz.profile_photo_url}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words font-semibold text-gray-900">
                      {formatPublicTutorName(ustaz.name)}
                    </h3>
                    <p className="break-words text-sm text-gray-500">{tutorMeta.join(' · ')}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <VerificationBadge status={ustaz.verification_status} />
                      {DIASPORA_QURAN_ENABLED && ustaz.offers_online && (
                        <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full text-xs font-medium">
                          Also available online
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Subjects */}
                <div className="flex flex-wrap gap-1 mb-4">
                  {displaySubjects.slice(0, 3).map((subject) => (
                    <span
                      key={subject}
                      className="max-w-full break-words rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700"
                    >
                      {subject}
                    </span>
                  ))}
                  {displaySubjects.length > 3 && (
                    <span className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-full">
                      +{displaySubjects.length - 3} more
                    </span>
                  )}
                </div>

                {/* Info */}
                <div className="space-y-2 mb-4 text-sm text-gray-600">
                  {(() => {
                    const ratingValue = parseAverageRating(ustaz.average_rating)
                    const reviewCount =
                      typeof ustaz.review_count === 'number'
                        ? ustaz.review_count
                        : null
                    const hasReviews =
                      reviewCount !== null ? reviewCount > 0 : ratingValue > 0
                    if (!hasReviews) return null

                    return (
                      <div className="flex items-center gap-2">
                        <StarRating rating={ratingValue} size="sm" />
                        <span className="text-sm text-gray-500">
                          {`${ratingValue.toFixed(1)}${
                            reviewCount !== null
                              ? ` (${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'})`
                              : ''
                          }`}
                        </span>
                      </div>
                    )
                  })()}
                  <p>
                    <span className="font-medium">Experience:</span>{' '}
                    {(ustaz.experience_years ?? 0) >= 20
                      ? '20+ years'
                      : `${ustaz.experience_years ?? 0} ${
                          ustaz.experience_years === 1 ? 'year' : 'years'
                        }`}
                  </p>
                  <p>
                    <span className="font-medium">Rate:</span>{' '}
                    GMD {(ustaz.hourly_rate || 0).toLocaleString()}/hour
                  </p>
                  {ustaz.languages && ustaz.languages.length > 0 && (
                    <p>
                      <span className="font-medium">Languages:</span>{' '}
                      {ustaz.languages.slice(0, 3).join(', ')}
                    </p>
                  )}
                </div>

                {/* Profile link */}
                <Link
                  href={`/tutor/${ustaz.id}`}
                  className="flex min-h-12 w-full items-center justify-center rounded-lg bg-emerald-600 px-4 py-3 text-center text-white transition hover:bg-emerald-700"
                >
                  View Profile
                </Link>
                </div>
              )
            })}
          </div>
        )}
      </main>

      <Footer />
    </div>
  )
}

export default function FindUstazClient({ initialTutors }: FindUstazClientProps) {
  return <FindUstazInner initialTutors={initialTutors} />
}
