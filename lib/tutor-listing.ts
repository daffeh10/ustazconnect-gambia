// Shapes and pure helpers for the public tutor listing. Isomorphic on purpose:
// no server-only imports, so pages, client components and API routes all agree
// on what "a complete profile" and "teaches here" mean.

import { matchesSubjectSearch } from '@/lib/subject-search'
import { normalizeTutorVerificationStatus } from '@/lib/tutor-review'

export const PUBLIC_TUTOR_COLUMNS =
  'id,name,location,subjects,experience_years,hourly_rate,bio,available_days,available_times,profile_photo_url,offers_online,languages,areas_covered,age_groups,education,verification_status,average_rating,created_at,gender,is_test_account'

export interface PublicTutor {
  id: string
  name: string
  location: string | null
  subjects: string[] | null
  experience_years: number | null
  hourly_rate: number | null
  bio: string | null
  available_days: string[] | null
  available_times: string[] | null
  profile_photo_url: string | null
  offers_online: boolean | null
  languages: string[] | null
  areas_covered: string[] | null
  age_groups: string[] | null
  education: string | null
  verification_status: string | null
  average_rating: number | string | null
  created_at: string | null
  gender: string | null
  is_test_account: boolean | null
  review_count?: number
}

export interface PublicTutorReview {
  id: string
  family_name: string
  rating: number
  comment: string | null
  would_recommend: boolean
  tutor_response: string | null
  created_at: string
}

function sameText(a: string | null | undefined, b: string) {
  return (a || '').trim().toLowerCase() === b.trim().toLowerCase()
}

/** True when the tutor is based in the area or lists it as one they travel to. */
export function tutorServesLocation(
  tutor: Pick<PublicTutor, 'location' | 'areas_covered'>,
  location: string
) {
  if (sameText(tutor.location, location)) return true
  return (tutor.areas_covered || []).some((area) => sameText(area, location))
}

export function tutorTeachesSubject(tutor: Pick<PublicTutor, 'subjects'>, subject: string) {
  return matchesSubjectSearch(tutor.subjects, subject)
}

function verificationRank(status: string | null | undefined) {
  const normalized = normalizeTutorVerificationStatus(status)
  if (normalized === 'qualification_verified' || normalized === 'premium') return 3
  if (normalized === 'profile_reviewed') return 2
  return 1
}

function detailScore(tutor: PublicTutor) {
  return (
    Number(Boolean(tutor.bio?.trim())) +
    Number((tutor.available_days || []).length > 0) +
    Number((tutor.languages || []).length > 0) +
    Number((tutor.areas_covered || []).length > 0)
  )
}

/**
 * Default listing order: a face first, because a parent choosing who comes into
 * their home skips profiles without one; then review level, reviews, and how
 * much of the profile is filled in.
 */
export function comparePublicTutors(a: PublicTutor, b: PublicTutor) {
  return (
    Number(Boolean(b.profile_photo_url)) - Number(Boolean(a.profile_photo_url)) ||
    verificationRank(b.verification_status) - verificationRank(a.verification_status) ||
    (b.review_count || 0) - (a.review_count || 0) ||
    detailScore(b) - detailScore(a)
  )
}

export interface ProfileGapInput {
  profilePhotoUrl: string | null | undefined
  bio: string | null | undefined
  availableDays: string[] | null | undefined
  areasCovered: string[] | null | undefined
  hasPackage: boolean
}

export interface ProfileGap {
  key: 'photo' | 'bio' | 'days' | 'areas' | 'package'
  title: string
  reason: string
}

/** What a tutor's public profile is still missing, most important first. */
export function getProfileGaps(input: ProfileGapInput): ProfileGap[] {
  const gaps: ProfileGap[] = []

  if (!input.profilePhotoUrl) {
    gaps.push({
      key: 'photo',
      title: 'Add a profile photo',
      reason: 'Parents want to see who will be teaching their child. Profiles with a photo are shown first.',
    })
  }
  if (!input.bio?.trim()) {
    gaps.push({
      key: 'bio',
      title: 'Write a short introduction',
      reason: 'Two or three sentences on what you teach, where you studied and who you have taught.',
    })
  }
  if ((input.availableDays || []).length === 0) {
    gaps.push({
      key: 'days',
      title: 'Choose the days you can teach',
      reason: 'Families pick their lesson days from the ones you list.',
    })
  }
  if ((input.areasCovered || []).length === 0) {
    gaps.push({
      key: 'areas',
      title: 'List the areas you can travel to',
      reason: 'You appear in searches for every area you add, not only the one you live in.',
    })
  }
  if (!input.hasPackage) {
    gaps.push({
      key: 'package',
      title: 'Add a monthly package',
      reason: 'Most families budget by the month, for example 3 days a week for GMD 2,000.',
    })
  }

  return gaps
}
