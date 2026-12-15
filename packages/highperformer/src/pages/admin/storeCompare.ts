import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminField } from './types'

export type Change<T> = { from: T; to: T }
export type StoreDiff =
  | { kind: 'unharvested'; which: 'active' | 'candidate' | 'both' }
  | {
      kind: 'diff'
      cells: Change<number | null>
      genes: Change<number | null>
      embeddings: { added: string[]; removed: string[] }
      obsColumns: { added: string[]; removed: string[] }
      lostFields: { label: string; column: string }[]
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

/** How `candidate` differs from the active store, from their harvested metadata and descriptors. */
export function compareStores(active: AdminStore, candidate: AdminStore, dataset: AdminDataset, fields: AdminField[]): StoreDiff {
  const a = harvested(active)
  const c = harvested(candidate)
  if (!a || !c) return { kind: 'unharvested', which: !a && !c ? 'both' : !a ? 'active' : 'candidate' }
  const am = active.metadata!
  const cm = candidate.metadata!
  const candidateColumns = new Set(cm.obs_columns.map((x) => x.name))
  const lostFields = (dataset.bindings ?? [])
    .filter((b) => (b.state === 'auto' || b.state === 'column') && b.column != null && !candidateColumns.has(b.column))
    .map((b) => ({ label: fields.find((f) => f.key === b.field)?.label ?? b.field, column: b.column! }))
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
    descriptors,
  }
}
