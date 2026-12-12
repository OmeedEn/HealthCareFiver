'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { Briefcase, Building2, Shield } from 'lucide-react'

type DemoRole = 'contractor' | 'facility' | 'admin'

interface DemoRoleSwitcherProps {
  current: DemoRole
}

const ROLES: { value: DemoRole; label: string; icon: React.ElementType }[] = [
  { value: 'contractor', label: 'Contractor', icon: Briefcase },
  { value: 'facility', label: 'Facility', icon: Building2 },
  { value: 'admin', label: 'Admin', icon: Shield },
]

// 1 day TTL is plenty for a demo session; path=/ so layout + nested routes
// all see the same value. Module-level so the React Compiler lint doesn't
// flag the `document` write inside the component.
function persistDemoRole(role: DemoRole) {
  document.cookie = `demo_role=${role}; path=/; max-age=86400; SameSite=Lax`
}

/**
 * Persists the chosen demo role to a `demo_role` cookie and refreshes the
 * route so both the layout (sidebar nav) and the dashboard page pick it up.
 * Only rendered when isDemoMode() is true on the server.
 */
/**
 * 1 day TTL is plenty for a demo session; path=/ so layout + nested routes
 * all see the same value. Kept outside the component so the cookie write
 * isn't flagged as mutating a global during render (react-hooks/immutability).
 */
function persistDemoRole(role: DemoRole) {
  document.cookie = `demo_role=${role}; path=/; max-age=86400; SameSite=Lax`
}

export function DemoRoleSwitcher({ current }: DemoRoleSwitcherProps) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function setRole(role: DemoRole) {
    if (role === current) return
    persistDemoRole(role)
    startTransition(() => router.refresh())
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e3dfd6] bg-white p-1 text-sm shadow-sm">
      <span className="ml-2 mr-1 hidden text-xs font-medium uppercase tracking-wide text-[#5f5d57] sm:inline">
        View as
      </span>
      {ROLES.map((r) => {
        const Icon = r.icon
        const active = r.value === current
        return (
          <button
            key={r.value}
            type="button"
            onClick={() => setRole(r.value)}
            disabled={pending}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              active
                ? 'bg-[#eceefe] text-[#2330c8]'
                : 'text-[#5f5d57] hover:bg-[#f6f4ef] hover:text-[#1a1a17]'
            } disabled:opacity-60`}
          >
            <Icon className="size-3.5" />
            {r.label}
          </button>
        )
      })}
    </div>
  )
}
