import type { AdminCollection, AdminDataset } from './types'

type Metadata = AdminDataset['metadata']

export type StrataState = 'unknown' | 'none' | 'yes'

export function strataState(md: Metadata): StrataState {
  if (md == null || md.strata == null) return 'unknown'
  const { atomic, coarse } = md.strata
  if (atomic == null && coarse.length === 0) return 'none'
  return 'yes'
}


export type HarvestState =
  | { kind: 'unknown' }
  | { kind: 'ok'; at: string }
  | { kind: 'error'; at: string; error: string }

export function harvestState(md: Metadata): HarvestState {
  if (md == null) return { kind: 'unknown' }
  if (md.status === 'ok') return { kind: 'ok', at: md.last_attempt_at }
  if (md.status === 'error') {
    return { kind: 'error', at: md.last_attempt_at, error: md.error ?? '' }
  }
  return { kind: 'unknown' }
}

export function collectionName(
  id: string | null,
  collections: AdminCollection[],
): string | null {
  if (id == null) return null
  const match = collections.find((c) => c.id === id)
  return match ? match.name : null
}

// The API sends naive UTC timestamps (no zone). JS parses those as local
// time, so add the Z before parsing.
export function parseServerTime(iso: string): number {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(iso)
  return Date.parse(hasZone ? iso : `${iso}Z`)
}

export function relativeTime(iso: string, now = Date.now()): string {
  const t = parseServerTime(iso)
  if (Number.isNaN(t)) return ''
  const s = Math.max(0, Math.round((now - t) / 1000))
  if (s < 60) return 'just now'
  const units: Array<[number, string]> = [
    [86400, 'd'],
    [3600, 'h'],
    [60, 'm'],
  ]
  for (const [size, label] of units) {
    if (s >= size) return `${Math.floor(s / size)}${label} ago`
  }
  return ''
}

// Local date and time for display, e.g. "Dec 9, 2026, 4:36 PM (23m ago)"; timeStyle 'medium' adds seconds.
export function formatServerTime(
  iso: string | null | undefined,
  now = Date.now(),
  timeStyle: 'short' | 'medium' = 'short',
): string | null {
  if (!iso) return null
  const t = parseServerTime(iso)
  if (Number.isNaN(t)) return iso
  const local = new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle })
  return `${local} (${relativeTime(iso, now)})`
}

export function userDisplayName(u: { name: string | null; provider_sub: string | null; id: string }): string {
  return u.name || u.provider_sub || u.id
}
