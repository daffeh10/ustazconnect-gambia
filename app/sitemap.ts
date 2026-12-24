import type { MetadataRoute } from 'next'
import { loadPublicTutorsCached } from '@/lib/public-tutors'
import { DIASPORA_QURAN_ENABLED } from '@/lib/features'
import { getLandingPagesWithTutors, getSiteUrl } from '@/lib/seo'

// Regenerated hourly, so a tutor approved today is listed without a redeploy.
export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl()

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
      // Open family requests: changes daily, and tutors search for work.
      url: `${baseUrl}/requests`,
      changeFrequency: 'daily',
      priority: 0.7,
    },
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
    ...['/terms', '/privacy', '/refund-policy', '/tutor-conduct'].map((path) => ({
      url: `${baseUrl}${path}`,
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
  ]
  const tutors = await loadPublicTutorsCached()
  if (tutors === null) return staticRoutes

  // Only subject-and-area pages that have a tutor to show. The empty ones are
  // marked noindex, and listing them here would contradict that.
  const seoRoutes: MetadataRoute.Sitemap = getLandingPagesWithTutors(tutors).map((page) => ({
    url: `${baseUrl}${page.href}`,
    changeFrequency: 'weekly' as const,
    priority: 0.65,
  }))

  const tutorRoutes: MetadataRoute.Sitemap = tutors.map((tutor) => ({
    url: `${baseUrl}/tutor/${tutor.id}`,
    changeFrequency: 'weekly',
    priority: 0.8,
  }))

  return [...staticRoutes, ...seoRoutes, ...tutorRoutes]
}
