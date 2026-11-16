import type { Metadata } from 'next'
import { cache } from 'react'
import { notFound } from 'next/navigation'
import UstazProfileClient from './UstazProfileClient'
import { loadPublicTutorProfile } from '@/lib/public-tutors'
import { formatPublicTutorName } from '@/lib/tutor-review'
import { normalizeTutorSubjects } from '@/lib/tutor-subjects'
import { DIASPORA_QURAN_ENABLED } from '@/lib/features'

// cache() dedupes this across generateMetadata and the page render, which Next
// runs as two passes over the same request.
const loadProfile = cache(loadPublicTutorProfile)

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const { tutor } = await loadProfile(id)

  if (!tutor) {
    return {
      title: 'Tutor Profile | TutorConnect Gambia',
      description: 'Browse tutor profiles across The Gambia on TutorConnect Gambia.',
    }
  }

  const name = formatPublicTutorName(tutor.name)
  const location = tutor.location?.trim() || 'The Gambia'
  const subjects = normalizeTutorSubjects(tutor.subjects).slice(0, 3).join(', ')
  const subjectText = subjects || 'multiple subjects'
  const hourlyRate =
    typeof tutor.hourly_rate === 'number' && Number.isFinite(tutor.hourly_rate)
      ? `GMD ${tutor.hourly_rate.toLocaleString()}/hour`
      : 'See profile for rate'
  const summary = `${name} teaches ${subjectText} in ${location}. ${hourlyRate}. In-home lessons.`
  const title = `${name}, ${subjects ? `${subjects.split(', ')[0]} tutor` : 'tutor'} in ${location}`

  return {
    title: `${title} | TutorConnect Gambia`,
    description: summary,
    alternates: { canonical: `/tutor/${tutor.id}` },
    openGraph: {
      type: 'profile',
      siteName: 'TutorConnect Gambia',
      url: `/tutor/${tutor.id}`,
      title,
      description: summary,
      // A tutor's own photo makes the link recognisable when a parent forwards it.
      images: [tutor.profile_photo_url || '/opengraph-image'],
    },
    twitter: {
      card: tutor.profile_photo_url ? 'summary' : 'summary_large_image',
      title,
      description: summary,
    },
  }
}

export default async function UstazProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ lessonFormat?: string }>
}) {
  const { id } = await params
  const query = await searchParams
  const { tutor, reviews, lowestPackagePrice, lookupFailed } = await loadProfile(id)

  // Fail open on a lookup error: the client component retries in the browser, so
  // a blip shows its error state rather than a hard 404 on a real profile.
  if (!lookupFailed && !tutor) {
    notFound()
  }

  return (
    <UstazProfileClient
      id={id}
      initialTutor={tutor}
      initialReviews={reviews}
      lowestPackagePrice={lowestPackagePrice}
      defaultLessonFormat={
        DIASPORA_QURAN_ENABLED && query.lessonFormat === 'online'
          ? 'online'
          : 'in_person'
      }
    />
  )
}
