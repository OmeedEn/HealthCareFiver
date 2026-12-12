import type { Metadata } from 'next'

// The page is a client component, so its title lives here.
export const metadata: Metadata = { title: 'Two-factor verification — Ocora' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
