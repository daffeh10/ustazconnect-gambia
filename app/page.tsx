import type { Metadata } from 'next'
import Link from 'next/link'
import Header from './components/Header'
import Footer from './components/Footer'
import JsonLd from './components/JsonLd'
import MarketplaceSearch from './components/MarketplaceSearch'
import TutorCard from './components/TutorCard'
import { loadPublicTutorsCached } from '@/lib/public-tutors'
import {
  getLandingPagesWithTutors,
  organizationJsonLd,
  SEO_PRIORITY_SUBJECTS,
  websiteJsonLd,
  type LandingPageLink,
} from '@/lib/seo'
import { createAdminClient } from '@/lib/supabase/admin'
import type { PublicTutor } from '@/lib/tutor-listing'
import { normalizeTutorSubjects } from '@/lib/tutor-subjects'
import {
  compareHomepageTutors,
  HOMEPAGE_TUTOR_COUNT,
  HOMEPAGE_TUTOR_POOL_SIZE,
} from '@/lib/tutor-ranking'

export const metadata: Metadata = {
  alternates: { canonical: '/' },
}

export const dynamic = 'force-dynamic'

const AREAS_PER_SUBJECT = 8
const FAQ_AREA_COUNT = 6
const FAQ_SUBJECT_COUNT = 10

const FAMILY_STEPS = [
  {
    title: 'Compare tutors',
    description:
      'Search by subject and area. Each profile shows the price, the areas the tutor travels to, their availability and how far we have checked them.',
  },
  {
    title: 'Send a booking request',
    description:
      'Start with a GMD 150 intro session, or book hourly lessons or a monthly package. The tutor normally replies within 48 hours.',
  },
  {
    title: 'Pay and start lessons',
    description:
      'Once the tutor accepts, pay through secure Waychit checkout. Your lessons then appear in your family dashboard.',
  },
]

const TRUST_POINTS = [
  {
    title: 'Every tutor is approved first',
    description:
      'Our team reviews each tutor before their profile goes live. The badge on a profile shows how far we have checked them: Basic, Profile Reviewed or Qualification Verified.',
  },
  {
    title: 'The full price before you pay',
    description:
      'Tutors set their own rates in dalasi. The total, including the 3% family service fee, is shown before you pay. There is nothing to pay to search or to send a request.',
  },
  {
    title: 'Covered if it does not work out',
    description:
      'If a tutor cancels before the first lesson, you get a full refund. If the first lesson is not right for your child, you can ask for a refund within 48 hours.',
  },
]

interface SubjectAreaGroup {
  subject: string
  pages: LandingPageLink[]
}

/** Area links for each subject that has tutors, busiest areas first. */
function groupLandingPagesBySubject(pages: LandingPageLink[]): SubjectAreaGroup[] {
  return SEO_PRIORITY_SUBJECTS.map((subject) => ({
    subject,
    pages: pages
      .filter((page) => page.subject === subject)
      .sort((a, b) => b.tutorCount - a.tutorCount || a.location.localeCompare(b.location))
      .slice(0, AREAS_PER_SUBJECT),
  })).filter((group) => group.pages.length > 0)
}

interface ListingFacts {
  topAreas: string[]
  topSubjects: string[]
  lowestRate: number | null
  highestRate: number | null
}

function mostCommon(counts: Map<string, number>, limit: number) {
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([value]) => value)
}

/** Facts for the FAQ, taken from the live listing so the answers stay true. */
function summariseListing(tutors: PublicTutor[]): ListingFacts {
  const areaCounts = new Map<string, number>()
  const subjectCounts = new Map<string, number>()
  for (const tutor of tutors) {
    const area = tutor.location?.trim()
    if (area) areaCounts.set(area, (areaCounts.get(area) ?? 0) + 1)
    for (const subject of normalizeTutorSubjects(tutor.subjects)) {
      subjectCounts.set(subject, (subjectCounts.get(subject) ?? 0) + 1)
    }
  }

  const rates = tutors
    .map((tutor) => Number(tutor.hourly_rate))
    .filter((rate) => Number.isFinite(rate) && rate > 0)

  return {
    topAreas: mostCommon(areaCounts, FAQ_AREA_COUNT),
    topSubjects: mostCommon(subjectCounts, FAQ_SUBJECT_COUNT),
    lowestRate: rates.length > 0 ? Math.min(...rates) : null,
    highestRate: rates.length > 0 ? Math.max(...rates) : null,
  }
}

interface FaqItem {
  question: string
  answer: string
}

function buildFaq(facts: ListingFacts): FaqItem[] {
  const areaAnswer =
    facts.topAreas.length > 0
      ? `Tutors are based in areas including ${facts.topAreas.join(', ')}, and many travel to nearby areas. Each profile lists every area the tutor covers, and you can search by your own area.`
      : 'Tutors list the areas they live in and travel to, and you can search by your own area.'

  const rateAnswer =
    facts.lowestRate !== null && facts.highestRate !== null && facts.lowestRate !== facts.highestRate
      ? `Tutors set their own hourly rates. On TutorConnect Gambia they currently range from GMD ${facts.lowestRate.toLocaleString()} to GMD ${facts.highestRate.toLocaleString()} an hour. Some tutors also offer a monthly package, and a 3% family service fee is added at checkout.`
      : 'Tutors set their own hourly rates, shown on every profile. Some also offer a monthly package, and a 3% family service fee is added at checkout.'

  const subjectAnswer =
    facts.topSubjects.length > 0
      ? `The subjects most taught on TutorConnect Gambia right now are ${facts.topSubjects.join(', ')}. Search the directory to see every subject on offer.`
      : 'Tutors list the subjects they teach on their profiles. Search the directory to see every subject on offer.'

  return [
    {
      question: 'What is TutorConnect Gambia?',
      answer:
        'TutorConnect Gambia is a Gambian website for finding private tutors who teach in person, at your home. You compare tutors by subject, area and price, send a booking request, and pay securely online once the tutor accepts.',
    },
    { question: 'Which subjects can I find a tutor for?', answer: subjectAnswer },
    { question: 'Which areas do the tutors cover?', answer: areaAnswer },
    { question: 'How much does a tutor cost?', answer: rateAnswer },
    {
      question: 'How do I pay?',
      answer:
        'You pay online through Waychit, a secure checkout, after the tutor has accepted your request. Tutors are not allowed to ask you to pay them directly for lessons booked through TutorConnect Gambia.',
    },
    {
      question: 'How do I become a tutor?',
      answer:
        'Create a free tutor account and add your subjects, areas and hourly rate. Once our team approves your profile, families can book you. Uploading a qualification or a teaching reference earns a higher review badge. You keep 95% of every lesson.',
    },
  ]
}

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
  const [tutors, listing] = await Promise.all([loadHomepageTutors(), loadPublicTutorsCached()])
  const subjectAreaGroups = groupLandingPagesBySubject(getLandingPagesWithTutors(listing ?? []))
  const faq = buildFaq(summariseListing(listing ?? []))

  return (
    <div className="min-h-screen bg-white">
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

        <section className="border-y border-gray-200 bg-gray-50">
          <div className="mx-auto max-w-6xl px-4 py-12 md:py-14">
            <h2 className="text-2xl font-bold text-gray-950">How booking a tutor works</h2>
            <ol className="mt-7 grid gap-6 md:grid-cols-3">
              {FAMILY_STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm"
                >
                  <span className="text-sm font-bold text-emerald-700">STEP {index + 1}</span>
                  <h3 className="mt-2 font-semibold text-gray-950">{step.title}</h3>
                  <p className="mt-2 text-gray-600">{step.description}</p>
                </li>
              ))}
            </ol>
            <Link
              href="/how-it-works"
              className="mt-6 inline-flex min-h-12 items-center font-semibold text-emerald-700 hover:text-emerald-800"
            >
              See lesson options and prices
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12 md:py-14">
          <h2 className="text-2xl font-bold text-gray-950">Why families book through TutorConnect</h2>
          <div className="mt-7 grid gap-7 md:grid-cols-3">
            {TRUST_POINTS.map((point) => (
              <div key={point.title}>
                <h3 className="font-semibold text-gray-950">{point.title}</h3>
                <p className="mt-2 text-gray-600">{point.description}</p>
              </div>
            ))}
          </div>
          <Link
            href="/refund-policy"
            className="mt-6 inline-flex min-h-12 items-center font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Read the refund policy
          </Link>
        </section>

        {subjectAreaGroups.length > 0 && (
          <section className="border-t border-gray-200 bg-gray-50">
            <div className="mx-auto max-w-6xl px-4 py-12 md:py-14">
              <h2 className="text-2xl font-bold text-gray-950">Find a tutor by subject and area</h2>
              <p className="mt-1 text-gray-600">
                Tutors who teach these subjects in these areas right now.
              </p>
              <div className="mt-7 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
                {subjectAreaGroups.map((group) => (
                  <div key={group.subject}>
                    <h3 className="font-semibold text-gray-950">{group.subject} tutors</h3>
                    <ul className="mt-2 flex flex-wrap gap-x-4">
                      {group.pages.map((page) => (
                        <li key={page.href}>
                          <Link
                            href={page.href}
                            className="inline-flex min-h-12 items-center text-emerald-700 hover:text-emerald-800 hover:underline"
                          >
                            {page.location}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="mx-auto max-w-3xl px-4 py-12 md:py-14">
          <h2 className="text-2xl font-bold text-gray-950">Questions families ask</h2>
          <div className="mt-6 divide-y divide-gray-200 border-y border-gray-200">
            {faq.map((item) => (
              <details key={item.question} className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold text-gray-950">
                  {item.question}
                  <span
                    aria-hidden="true"
                    className="text-xl text-emerald-700 transition group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="pb-4 text-gray-600">{item.answer}</p>
              </details>
            ))}
          </div>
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
