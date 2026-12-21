import type { MetadataRoute } from 'next'
import { getSiteUrl } from '@/lib/seo'

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl()

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Booking, sign-in and account pages stay crawlable on purpose: they carry
      // a noindex tag, which a crawler can only read if it is allowed in. /api/
      // stays open too, because Google's renderer must be able to fetch the data
      // a page loads in the browser.
      disallow: ['/admin/', '/dashboard', '/family/', '/payment/'],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  }
}
