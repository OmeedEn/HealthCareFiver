import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteHeader } from '@/components/marketing/site-header'
import { SiteFooter } from '@/components/marketing/site-footer'

export const metadata: Metadata = {
  title: 'Page not found — Ocora',
  robots: { index: false },
}

const btnBase =
  'inline-flex h-12 items-center justify-center gap-2 rounded-md px-6 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2'

/** Branded 404 for unmatched URLs and notFound() calls without a closer boundary. */
export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <SiteHeader />
      <main className="flex-1">
        <section className="border-b border-line bg-paper">
          <div className="mx-auto w-full max-w-[90rem] px-4 pb-14 pt-10 sm:px-6 sm:pb-20 sm:pt-14 lg:px-10">
            <p className="text-sm font-semibold uppercase tracking-wide text-brand">Error 404</p>
            <h1 className="type-expanded mt-10 max-w-[16ch] text-[clamp(2.75rem,7vw,6.5rem)] font-semibold leading-[0.92] text-ink text-balance sm:mt-14">
              We couldn&apos;t find that page
            </h1>
            <div className="mt-12 grid gap-8 border-t-2 border-ink pt-8 lg:grid-cols-12 lg:gap-10">
              <p className="max-w-[52ch] text-lg leading-relaxed text-ink-muted lg:col-span-6">
                The link may be broken, or the page may have moved. Head back home or browse
                reviewed health professionals.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row lg:col-span-6 lg:justify-end">
                <Link
                  href="/find-care"
                  className={`${btnBase} bg-brand text-white hover:bg-brand-hover focus-visible:outline-brand`}
                >
                  Find a professional
                </Link>
                <Link
                  href="/"
                  className={`${btnBase} border border-ink text-ink hover:bg-ink hover:text-paper focus-visible:outline-brand`}
                >
                  Back to home
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
