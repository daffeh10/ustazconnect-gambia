'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getProfileGaps } from '@/lib/tutor-listing'

interface ProfileCompletenessCardProps {
  tutorId: string
  profilePhotoUrl: string
  bio: string
  availableDays: string[]
  areasCovered: string[]
}

const TOTAL_ITEMS = 5

export default function ProfileCompletenessCard({
  tutorId,
  profilePhotoUrl,
  bio,
  availableDays,
  areasCovered,
}: ProfileCompletenessCardProps) {
  const [supabase] = useState(() => createClient())
  // Null until we know. An unknown answer must not accuse a tutor who has one.
  const [hasPackage, setHasPackage] = useState<boolean | null>(null)

  useEffect(() => {
    let isMounted = true

    async function loadPackageCount() {
      try {
        const { count, error } = await supabase
          .from('tutor_packages')
          .select('id', { count: 'exact', head: true })
          .eq('tutor_id', tutorId)

        if (error) throw error
        if (isMounted) setHasPackage((count ?? 0) > 0)
      } catch (error) {
        console.error('Could not check tutor packages', error)
        if (isMounted) setHasPackage(true)
      }
    }

    void loadPackageCount()

    return () => {
      isMounted = false
    }
  }, [supabase, tutorId])

  if (hasPackage === null) {
    return <div className="mt-4 h-24 animate-pulse rounded-xl bg-gray-100" aria-label="Checking your profile" />
  }

  const gaps = getProfileGaps({ profilePhotoUrl, bio, availableDays, areasCovered, hasPackage })
  if (gaps.length === 0) return null

  const completed = TOTAL_ITEMS - gaps.length

  return (
    <section
      aria-labelledby="profile-completeness-heading"
      className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm text-gray-800"
    >
      <h2 id="profile-completeness-heading" className="text-base font-semibold text-gray-900">
        Your profile is {completed} of {TOTAL_ITEMS} complete
      </h2>
      <p className="mt-1 text-gray-700">
        Families compare tutors side by side. Finish these and your profile is shown
        ahead of incomplete ones.
      </p>
      <ul className="mt-3 space-y-3">
        {gaps.map((gap) => (
          <li key={gap.key}>
            <p className="font-medium text-gray-900">{gap.title}</p>
            <p className="text-gray-700">{gap.reason}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-gray-600">
        Everything is on the Profile tab below. Monthly packages are at the bottom of it.
        Remember to save your changes.
      </p>
    </section>
  )
}
