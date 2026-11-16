import type { MetadataRoute } from 'next'
import { ALL_LOCATIONS, ALL_SUBJECTS } from '@/lib/constants'
import { toSeoSlug } from '@/lib/seo-slugs'
import { loadPublicTutorsCached } from '@/lib/public-tutors'
import { tutorServesLocation, tutorTeachesSubject } from '@/lib/tutor-listing'
import { DIASPORA_QURAN_ENABLED } from '@/lib/features'

// Regenerated hourly, so a tutor approved today is listed without a redeploy.
export const revalidate = 3600

function getBaseUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://tutorconnectgambia.com').replace(/\/$/, '')
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getBaseUrl()

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${baseUrl}/find-tutor`,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/how-it-works`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    ...(DIASPORA_QURAN_ENABLED
      ? [
          {
            url: `${baseUrl}/online-quran`,
            changeFrequency: 'weekly' as const,
            priority: 0.9,
          },
        ]
      : []),
    {
      url: `${baseUrl}/register`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/register/tutor`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      // Arabic tutor registration, for Quran teachers who do not read English.
      url: `${baseUrl}/register/tutor/ar`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
  ]
  const tutors = await loadPublicTutorsCached()
  if (tutors === null) return staticRoutes

  const prioritySubjects = ALL_SUBJECTS.filter((subject) =>
    ['Quran', 'Math', 'English', 'WASSCE', 'Physics', 'Arabic'].some((term) =>
      subject.toLowerCase().includes(term.toLowerCase())
    )
  )
  // Only subject-and-area pages that have a tutor to show. The empty ones are
  // marked noindex, and listing them here would contradict that.
  const seoRoutes: MetadataRoute.Sitemap = ALL_LOCATIONS.slice(0, 30).flatMap((location) =>
    prioritySubjects
      .filter((subject) =>
        tutors.some(
          (tutor) => tutorTeachesSubject(tutor, subject) && tutorServesLocation(tutor, location)
        )
      )
      .map((subject) => ({
        url: `${baseUrl}/tutors/${toSeoSlug(location)}/${toSeoSlug(subject)}`,
        changeFrequency: 'weekly' as const,
        priority: 0.65,
      }))
  )

  const tutorRoutes: MetadataRoute.Sitemap = tutors.map((tutor) => ({
    url: `${baseUrl}/tutor/${tutor.id}`,
    changeFrequency: 'weekly',
    priority: 0.8,
  }))

  return [...staticRoutes, ...seoRoutes, ...tutorRoutes]
}
