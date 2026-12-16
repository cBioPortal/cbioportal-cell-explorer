import type { AdminStore } from './storesApi'
import type { AdminField, FieldBinding } from './types'

export type Change<T> = { from: T; to: T }
export type StoreDiff =
  | { kind: 'unharvested'; which: 'active' | 'candidate' | 'both' }
  | {
      kind: 'diff'
      cells: Change<number | null>
      genes: Change<number | null>
      embeddings: { added: string[]; removed: string[] }
      obsColumns: { added: string[]; removed: string[] }
      /** Fields the active store feeds that the candidate, by its own links, does not. */
      lostFields: { label: string; column: string }[]
      /** Fields the candidate's own links feed from another column or constant. */
      switchedFields: { label: string; from: string; to: string }[]
      descriptors: { key: string; from: string | null; to: string | null }[]
    }

type Descriptor = string | { share: number; release: string } | null | undefined

/** A descriptor value as shown: the resolved share reads like "99.9% (GENCODE v44)". */
function show(v: Descriptor): string | null {
  if (v == null) return null
  if (typeof v === 'string') return v
  return `${(v.share * 100).toFixed(1)}% (${v.release})`
}

const harvested = (s: AdminStore) => s.metadata != null && s.metadata.fetched_at != null

function setDiff(from: string[], to: string[]) {
  const a = new Set(from)
  const b = new Set(to)
  return { added: to.filter((x) => !a.has(x)), removed: from.filter((x) => !b.has(x)) }
}

/** What feeds a field in a store, as shown: its column, `the constant 'v'`, or null for nothing. */
function source(b: FieldBinding | undefined): string | null {
  if (!b) return null
  if (b.problem == null && b.column != null) return b.column
  return b.constant != null ? `the constant '${b.constant}'` : null
}

/** How `candidate` differs from the active store, from their harvested metadata, descriptors and each store's own links. */
export function compareStores(active: AdminStore, candidate: AdminStore, fields: AdminField[]): StoreDiff {
  const a = harvested(active)
  const c = harvested(candidate)
  if (!a || !c) return { kind: 'unharvested', which: !a && !c ? 'both' : !a ? 'active' : 'candidate' }
  const am = active.metadata!
  const cm = candidate.metadata!
  const label = (key: string) => fields.find((f) => f.key === key)?.label ?? key
  const after = new Map(candidate.bindings.map((b) => [b.field, source(b)]))
  const lostFields: { label: string; column: string }[] = []
  const switchedFields: { label: string; from: string; to: string }[] = []
  for (const b of active.bindings) {
    const from = source(b)
    const to = after.get(b.field) ?? null
    if (from == null || from === to) continue
    if (to == null) lostFields.push({ label: label(b.field), column: from })
    else switchedFields.push({ label: label(b.field), from, to })
  }
  const ae = active.descriptors?.effective
  const ce = candidate.descriptors?.effective
  const descriptors =
    ae && ce
      ? (Object.keys(ae) as (keyof typeof ae)[])
          .map((k) => ({ key: k, from: show(ae[k]), to: show(ce[k]) }))
          .filter((d) => d.from !== d.to)
      : []
  return {
    kind: 'diff',
    cells: { from: am.n_obs, to: cm.n_obs },
    genes: { from: am.n_vars, to: cm.n_vars },
    embeddings: setDiff(am.obsm_keys, cm.obsm_keys),
    obsColumns: setDiff(am.obs_columns.map((x) => x.name), cm.obs_columns.map((x) => x.name)),
    lostFields,
    switchedFields,
    descriptors,
  }
}
