import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site-url'

// Public marketing pages only. Signed-in areas are disallowed in robots.ts.
const PAGES: { path: string; changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly'; priority: number }[] = [
  { path: '/', changeFrequency: 'weekly', priority: 1 },
  { path: '/find-care', changeFrequency: 'daily', priority: 0.9 },
  { path: '/how-it-works', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/for-professionals', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/for-organizations', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/events-and-training', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/signup', changeFrequency: 'yearly', priority: 0.5 },
  { path: '/login', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/terms', changeFrequency: 'yearly', priority: 0.2 },
  { path: '/privacy', changeFrequency: 'yearly', priority: 0.2 },
  { path: '/legal/booking-terms', changeFrequency: 'yearly', priority: 0.2 },
  { path: '/legal/contractor-agreement', changeFrequency: 'yearly', priority: 0.2 },
  { path: '/legal/organization-agreement', changeFrequency: 'yearly', priority: 0.2 },
]

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl()
  return PAGES.map(({ path, changeFrequency, priority }) => ({
    url: path === '/' ? base : `${base}${path}`,
    changeFrequency,
    priority,
  }))
}
