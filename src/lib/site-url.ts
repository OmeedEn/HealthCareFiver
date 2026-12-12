const FALLBACK_SITE_URL = 'https://health-care-fiver.vercel.app'

/** Canonical origin for robots.txt, sitemap.xml and other absolute URLs (no trailing slash). */
export function siteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || FALLBACK_SITE_URL
  return raw.replace(/\/+$/, '')
}
