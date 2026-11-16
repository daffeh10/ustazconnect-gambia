import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Header from '@/app/components/Header'
import Footer from '@/app/components/Footer'
import TutorCard from '@/app/components/TutorCard'
import TutorRequestForm from '@/app/components/TutorRequestForm'
import { ALL_LOCATIONS, ALL_SUBJECTS } from '@/lib/constants'
import { loadPublicTutorsCached } from '@/lib/public-tutors'
import { findBySeoSlug, toSeoSlug } from '@/lib/seo-slugs'
import {
  comparePublicTutors,
  tutorServesLocation,
  tutorTeachesSubject,
  type PublicTutor,
} from '@/lib/tutor-listing'
import {
  HIFZ_QURAN_MEMORISATION,
  QURAN_READING_WITH_TAJWEED,
} from '@/lib/tutor-subjects'

// Rebuilt hourly so a newly approved tutor appears without a redeploy.
export const revalidate = 3600

const OTHER_AREA_TUTOR_LIMIT = 4

interface SeoTutorPageProps {
  params: Promise<{
    locationSlug: string
    subjectSlug: string
  }>
}

function findSubjectBySlug(subjectSlug: string) {
  const currentSubject = findBySeoSlug(ALL_SUBJECTS, subjectSlug)
  if (currentSubject) return currentSubject

  if (subjectSlug === 'quran-reading' || subjectSlug === 'tajweed') {
    return QURAN_READING_WITH_TAJWEED
  }

  if (subjectSlug === 'basic-mathematics') {
    return 'General Mathematics'
  }

  if (subjectSlug === 'arabic') {
    return 'Arabic Language'
  }

  if (
    subjectSlug === 'hifz-memorization' ||
    subjectSlug === 'hifz-memorisation'
  ) {
    return HIFZ_QURAN_MEMORISATION
  }

  return null
}

interface PageMatches {
  /** Null when the listing could not be loaded, as opposed to being empty. */
  local: PublicTutor[] | null
  elsewhere: PublicTutor[]
}

async function loadMatches(location: string, subject: string): Promise<PageMatches> {
  const tutors = await loadPublicTutorsCached()
  if (tutors === null) return { local: null, elsewhere: [] }

  const teachingSubject = tutors
    .filter((tutor) => tutorTeachesSubject(tutor, subject))
    .sort(comparePublicTutors)

  return {
    local: teachingSubject.filter((tutor) => tutorServesLocation(tutor, location)),
    elsewhere: teachingSubject
      .filter((tutor) => !tutorServesLocation(tutor, location))
      .slice(0, OTHER_AREA_TUTOR_LIMIT),
  }
}

export async function generateStaticParams() {
  const prioritySubjects = ALL_SUBJECTS.filter((subject) =>
    ['Quran', 'Math', 'English', 'WASSCE', 'Physics', 'Arabic'].some((term) =>
      subject.toLowerCase().includes(term.toLowerCase())
    )
  )
  const priorityLocations = ALL_LOCATIONS.slice(0, 30)

  return priorityLocations.flatMap((location) =>
    prioritySubjects.map((subject) => ({
      locationSlug: toSeoSlug(location),
      subjectSlug: toSeoSlug(subject),
    }))
  )
}

export async function generateMetadata({ params }: SeoTutorPageProps): Promise<Metadata> {
  const { locationSlug, subjectSlug } = await params
  const location = findBySeoSlug(ALL_LOCATIONS, locationSlug)
  const subject = findSubjectBySlug(subjectSlug)

  if (!location || !subject) {
    return {
      title: 'TutorConnect Gambia',
    }
  }

  const { local } = await loadMatches(location, subject)
  const title = `${subject} Tutor in ${location} | TutorConnect Gambia`
  const canonical = `/tutors/${toSeoSlug(location)}/${toSeoSlug(subject)}`

  if (local !== null && local.length === 0) {
    return {
      title,
      description: `Looking for a ${subject} tutor in ${location}? Tell TutorConnect Gambia what you need and we will find one for you.`,
      alternates: { canonical },
      // Nothing to show a searcher yet. Keep the page out of the index until a
      // tutor serves this area, but let crawlers follow its links.
      robots: { index: false, follow: true },
    }
  }

  const count = local?.length ?? 0
  return {
    title,
    description:
      count > 0
        ? `${count} ${subject} ${count === 1 ? 'tutor teaches' : 'tutors teach'} in ${location}. Compare profiles and rates, then book through TutorConnect Gambia.`
        : `Find ${subject} tutors in ${location}. Compare profiles and rates, then book through TutorConnect Gambia.`,
    alternates: { canonical },
  }
}

export default async function SeoTutorPage({ params }: SeoTutorPageProps) {
  const { locationSlug, subjectSlug } = await params
  const location = findBySeoSlug(ALL_LOCATIONS, locationSlug)
  const subject = findSubjectBySlug(subjectSlug)

  if (!location || !subject) notFound()

  const { local, elsewhere } = await loadMatches(location, subject)
  const searchHref = `/find-tutor?location=${encodeURIComponent(location)}&subject=${encodeURIComponent(subject)}`
  const subjectOnlyHref = `/find-tutor?subject=${encodeURIComponent(subject)}`
  const localTutors = local ?? []

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-10 md:py-12">
        <h1 className="text-3xl font-bold text-gray-900">
          {subject} tutor in {location}
        </h1>

        {local === null ? (
          <section className="mt-6 rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
            <p className="text-gray-600">
              We could not load the tutor list just now. You can still search the
              full directory.
            </p>
            <Link
              href={searchHref}
              className="mt-5 inline-flex min-h-12 items-center rounded-lg bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-700"
            >
              View Matching Tutors
            </Link>
          </section>
        ) : localTutors.length > 0 ? (
          <>
            <p className="mt-3 max-w-3xl text-gray-600">
              {localTutors.length === 1
                ? `1 tutor on TutorConnect Gambia teaches ${subject} in ${location}.`
                : `${localTutors.length} tutors on TutorConnect Gambia teach ${subject} in ${location}.`}{' '}
              Lessons are in person, at your home. Open a profile to see the price
              and send a booking request.
            </p>
            <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {localTutors.map((tutor) => (
                <TutorCard key={tutor.id} tutor={tutor} />
              ))}
            </div>
            <Link
              href={searchHref}
              className="mt-6 inline-flex min-h-12 items-center font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Filter these tutors by price or gender
            </Link>
          </>
        ) : (
          <>
            <p className="mt-3 max-w-3xl text-gray-600">
              No tutor on TutorConnect Gambia teaches {subject} in {location} yet.
              Leave your number and we will look for one for you.
            </p>
            <div className="mt-7 max-w-2xl">
              <TutorRequestForm
                defaultSubject={subject}
                defaultLocation={location}
                source={`/tutors/${locationSlug}/${subjectSlug}`}
              />
            </div>
          </>
        )}

        {local !== null && localTutors.length === 0 && elsewhere.length > 0 && (
          <section className="mt-12">
            <h2 className="text-2xl font-bold text-gray-900">
              {subject} tutors in other areas
            </h2>
            <p className="mt-1 text-gray-600">
              Some tutors travel. Open a profile to see the areas they cover.
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {elsewhere.map((tutor) => (
                <TutorCard key={tutor.id} tutor={tutor} />
              ))}
            </div>
            <Link
              href={subjectOnlyHref}
              className="mt-6 inline-flex min-h-12 items-center font-semibold text-emerald-700 hover:text-emerald-800"
            >
              View all {subject} tutors
            </Link>
          </section>
        )}
      </main>
      <Footer />
    </div>
  )
}
