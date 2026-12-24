// Server only: which approved tutors should hear about a family's request.

import { createAdminClient } from '@/lib/supabase/admin'
import {
  getNearbyArea,
  matchesLocationSearch,
  servesAnyLocation,
} from '@/lib/location-search'
import { matchesSubjectSearch } from '@/lib/subject-search'

/** Resend's free plan allows 100 emails a day; one request never takes more than this. */
export const MAX_TUTORS_EMAILED_PER_REQUEST = 10

export interface NotifiableTutor {
  id: string
  name: string
  email: string
  subjects: string[] | null
  location: string | null
  areas_covered: string[] | null
}

export async function loadNotifiableTutors(): Promise<NotifiableTutor[]> {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('tutor_profiles')
    .select('id,name,email,subjects,location,areas_covered')
    .eq('is_approved', true)
    .eq('is_active', true)
    .eq('is_test_account', false)

  if (error) throw error
  return ((data ?? []) as NotifiableTutor[]).filter((tutor) => Boolean(tutor.email?.trim()))
}

/**
 * Tutors who teach the subject and work in or near the area. "Near" is the same
 * region; an area we do not recognise only matches tutors who name it.
 */
export function findTutorsForRequest(
  tutors: NotifiableTutor[],
  request: { subject: string; location: string }
): NotifiableTutor[] {
  const nearby = getNearbyArea(request.location)

  return tutors
    .filter((tutor) => matchesSubjectSearch(tutor.subjects, request.subject))
    .filter((tutor) =>
      nearby
        ? servesAnyLocation(tutor, nearby.locations)
        : [tutor.location, ...(tutor.areas_covered || [])].some((area) =>
            matchesLocationSearch(area, request.location)
          )
    )
    // Tutors in the family's own area first, then the rest of the region.
    .sort(
      (a, b) =>
        Number(servesAnyLocation(b, [request.location])) -
        Number(servesAnyLocation(a, [request.location]))
    )
    .slice(0, MAX_TUTORS_EMAILED_PER_REQUEST)
}
