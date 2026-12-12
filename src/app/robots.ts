import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site-url'

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl()
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Signed-in and internal areas: nothing to index, and most redirect to /login.
      disallow: [
        '/admin',
        '/api/',
        '/dashboard',
        '/bookings',
        '/browse',
        '/contractor',
        '/facility',
        '/events/',
        '/events$',
        '/membership',
        '/messages',
        '/notifications',
        '/settings',
        '/onboarding',
        '/go-live',
        '/subscribe',
        '/mfa',
        '/callback',
        '/reset-password',
        '/login/continue',
      ],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  }
}
