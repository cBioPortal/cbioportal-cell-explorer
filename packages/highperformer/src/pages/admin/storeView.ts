import type { AdminStore } from './storesApi'
import type { AdminDataset } from './types'

/**
 * The dataset as one store describes it. The active store is the dataset
 * itself; a draft brings its own metadata, column links and default view,
 * and everything else (name, access, chat…) stays the dataset's.
 */
export function datasetForStore(dataset: AdminDataset, store: AdminStore): AdminDataset {
  if (store.is_active) return dataset
  return { ...dataset, metadata: store.metadata, bindings: store.bindings, default_view: store.default_view }
}
