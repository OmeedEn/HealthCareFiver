import { EVENT_FORMATS, ORG_EVENT_TYPES, labelFor } from '@/lib/onboarding/organization'

type FilterableEvent = { isFree: boolean; eventType: string | null; format: string | null }

/**
 * `?type=` event filters from the marketing event links: an event type
 * (ORG_EVENT_TYPES), a format (EVENT_FORMATS), or `free`. Unknown values
 * return null (show everything). Shared by the signed-in /events page and
 * the public /find-care "Services & events" tab.
 */
export function eventFilter(
  type: string | null | undefined
): { label: string; test: (l: FilterableEvent) => boolean } | null {
  if (!type) return null
  if (type === 'free') return { label: 'Free', test: (l) => l.isFree }
  if (ORG_EVENT_TYPES.some((t) => t.value === type)) {
    return { label: labelFor(ORG_EVENT_TYPES, type) ?? type, test: (l) => l.eventType === type }
  }
  if (EVENT_FORMATS.some((f) => f.value === type)) {
    return { label: labelFor(EVENT_FORMATS, type) ?? type, test: (l) => l.format === type }
  }
  return null
}
