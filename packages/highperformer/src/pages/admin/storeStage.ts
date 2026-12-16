import { harvestState } from './adminFormat'
import { unsetFilters } from './readiness'
import { datasetForStore } from './storeView'
import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminField } from './types'

/** Where a store is in its life: live now, live before, or never live (ready or not yet). */
export type StoreStage = 'live' | 'previous' | 'ready' | 'draft'

const LABELS = { live: 'Live', previous: 'Previous', ready: 'Ready', draft: 'Draft' } as const

/** A store's stage and, for a store never live, what it still lacks. */
export type StageInfo = { stage: StoreStage; notReady: string[] }

export const stageLabel = (stage: StoreStage) => LABELS[stage]

/** `v{n}`, or "this version" when the number isn't known. */
export const versionName = (version?: number) => (version != null ? `v${version}` : 'this version')

/** `v{n} · {Stage}`, then the store's label when it has one. */
export const storeLabel = (store: Pick<AdminStore, 'version' | 'label'>, stage: StoreStage) =>
  [`v${store.version}`, stageLabel(stage), store.label].filter(Boolean).join(' · ')

/**
 * A store's stage. Live and Previous come from history only; a store never
 * live is Ready once it is harvested, opens in the viewer and has every
 * filter set, else a Draft. `notReady` says what a never-live store lacks.
 * `dataset` is the dataset as the live store describes it.
 */
export function storeStage(dataset: AdminDataset, store: AdminStore, fields: AdminField[]): StageInfo {
  if (store.is_active) return { stage: 'live', notReady: [] }
  if (store.last_live_at) return { stage: 'previous', notReady: [] }
  const notReady: string[] = []
  const harvest = harvestState(store.metadata)
  if (harvest.kind === 'error') notReady.push('Harvest failed')
  else if (harvest.kind !== 'ok') notReady.push('Not harvested')
  if (store.explorable_problems.length) notReady.push(`Doesn't open in the viewer: ${store.explorable_problems.join('; ')}`)
  if (harvest.kind === 'ok') {
    for (const f of unsetFilters(datasetForStore(dataset, store), store, fields)) notReady.push(`Filter not set: ${f.label}`)
  }
  return { stage: notReady.length ? 'draft' : 'ready', notReady }
}
