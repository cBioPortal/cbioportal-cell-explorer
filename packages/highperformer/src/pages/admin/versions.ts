import { harvestState } from './adminFormat'
import { unsetFilters } from './readiness'
import { datasetForStore } from './storeView'
import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminField } from './types'

/** "version N", or "this version" when the number isn't known. */
export const versionName = (version?: number) => (version != null ? `version ${version}` : 'this version')

/** A store's name in a list: its label, else the last segment of its path. */
export const storeName = (s: Pick<AdminStore, 'label' | 'path'>) => s.label ?? s.path.split('/').filter(Boolean).pop() ?? s.path

/** `{n} · {name}`: the version number and the store's label, else its file name. */
export const storeLabel = (store: Pick<AdminStore, 'version' | 'label' | 'path'>) => `${store.version} · ${storeName(store)}`

/**
 * What the Make live confirm warns about for a version that isn't live: each
 * enabled filter with no source in it. (A version that can't open in the
 * viewer can't be made live at all, so that is not a warning.)
 * `dataset` is the dataset as the live store describes it.
 */
export function makeLiveWarnings(dataset: AdminDataset, store: AdminStore, fields: AdminField[]): string[] {
  if (store.is_active || harvestState(store.metadata).kind !== 'ok') return []
  return unsetFilters(datasetForStore(dataset, store), store, fields).map((f) => `The ${f.label} filter has no column assigned in version ${store.version}.`)
}
