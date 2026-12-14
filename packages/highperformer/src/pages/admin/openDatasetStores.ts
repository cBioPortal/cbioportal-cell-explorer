import { AnnDataStore, StrataStore } from '@cbioportal-cell-explorer/zarrstore'
import { api } from '../../api'
import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminDatasource } from './types'

export interface DatasetStores {
  strata: StrataStore
  adata: AnnDataStore
}

export interface DatasetAccess {
  url: string
  /** Request options carrying the credentials, for private datasets. */
  overrides?: RequestInit
}

/**
 * The store's URL, plus credentials when the dataset is private. `datasource`
 * is the store's own. An inactive store is asked for by id (admin preview).
 */
export async function datasetAccess(
  slug: string,
  dataset: AdminDataset,
  datasource: AdminDatasource,
  store: AdminStore,
): Promise<DatasetAccess> {
  if (dataset.is_public) return { url: `${datasource.base_url}/${store.path}` }
  const { data, error } = await api.POST('/api/datasets/{slug}/access', {
    params: { path: { slug }, ...(store.is_active ? {} : { query: { store: store.id } }) },
  })
  if (!data) {
    const detail = (error as { detail?: unknown } | undefined)?.detail
    throw new Error(typeof detail === 'string' ? detail : 'Dataset access was refused')
  }
  const url = data.url as string
  if (data.credential_type === 'bearer_token' && data.token) {
    return { url, overrides: { headers: { Authorization: `Bearer ${data.token}` } } }
  }
  if (data.credential_type === 'signed_cookies') return { url, overrides: { credentials: 'include' } }
  return { url }
}

export async function openDatasetStores(
  slug: string,
  dataset: AdminDataset,
  datasource: AdminDatasource,
  store: AdminStore,
  /** The store's recorded gene symbol column; null/absent names genes by the var index. */
  symbolColumn?: string | null,
): Promise<DatasetStores> {
  const { url, overrides } = await datasetAccess(slug, dataset, datasource, store)
  const adata = await AnnDataStore.open(url, overrides)
  adata.setGeneSymbolColumn(symbolColumn ?? null)
  const strata = await StrataStore.fromZarrStore(adata.zarrStore)
  return { strata, adata }
}
