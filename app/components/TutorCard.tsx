import Link from 'next/link'
import Avatar from './Avatar'
import VerificationBadge from './VerificationBadge'
import { formatPublicTutorName } from '@/lib/tutor-review'
import { normalizeTutorSubjects } from '@/lib/tutor-subjects'
import { formatTutorGenderLabel } from '@/lib/tutor-profile'

export interface TutorCardData {
  id: string
  name: string
  location: string | null
  subjects: string[] | null
  hourly_rate: number | null
  profile_photo_url: string | null
  verification_status: string | null
  gender?: string | null
  average_rating?: number | string | null
  review_count?: number
}

function formatReviews(tutor: TutorCardData) {
  const count = tutor.review_count ?? 0
  const average = Number(tutor.average_rating)
  if (count === 0 || !Number.isFinite(average) || average <= 0) return null

  return `${average.toFixed(1)} from ${count} ${count === 1 ? 'review' : 'reviews'}`
}

export default function TutorCard({ tutor }: { tutor: TutorCardData }) {
  const publicName = formatPublicTutorName(tutor.name)
  const displaySubjects = normalizeTutorSubjects(tutor.subjects)
  const reviewSummary = formatReviews(tutor)
  const genderLabel = formatTutorGenderLabel(tutor.gender)

  return (
    <article className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <Avatar name={publicName} photoUrl={tutor.profile_photo_url} size="md" />
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-gray-950">{publicName}</h3>
          <p className="truncate text-sm text-gray-500">
            {tutor.location || 'Location being updated'}
          </p>
          {genderLabel && <p className="text-sm font-medium text-gray-600">{genderLabel}</p>}
        </div>
      </div>
      <div className="mt-4">
        <VerificationBadge status={tutor.verification_status} />
      </div>
      <p className="mt-4 line-clamp-2 min-h-10 text-sm text-gray-600">
        {displaySubjects.slice(0, 3).join(', ') || 'Subjects being updated'}
      </p>
      <div className="mt-4 space-y-1 text-sm">
        <p className="font-semibold text-gray-950">
          {tutor.hourly_rate
            ? `GMD ${tutor.hourly_rate.toLocaleString()}/hour`
            : 'See profile for rate'}
        </p>
        {reviewSummary && <p className="text-gray-500">{reviewSummary}</p>}
      </div>
      <Link
        href={`/tutor/${tutor.id}`}
        className="mt-5 flex min-h-12 items-center justify-center rounded-lg bg-emerald-600 px-4 py-3 font-semibold text-white hover:bg-emerald-700"
      >
        View Profile
      </Link>
    </article>
  )
}
