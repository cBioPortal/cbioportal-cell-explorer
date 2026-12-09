import { AnnDataStore, StrataStore } from '@cbioportal-cell-explorer/zarrstore'
import { api } from '../../api'
import type { AdminDataset, AdminDatasource } from './types'

export interface DatasetStores {
  strata: StrataStore
  adata: AnnDataStore
}

export async function openDatasetStores(
  slug: string,
  dataset: AdminDataset,
  datasource: AdminDatasource,
): Promise<DatasetStores> {
  let url: string
  let overrides: RequestInit | undefined
  if (dataset.is_public) {
    url = `${datasource.base_url}/${dataset.path}`
  } else {
    const { data, error } = await api.POST('/api/datasets/{slug}/access', {
      params: { path: { slug } },
    })
    if (!data) {
      const detail = (error as { detail?: unknown } | undefined)?.detail
      throw new Error(typeof detail === 'string' ? detail : 'Dataset access was refused')
    }
    url = data.url as string
    if (data.credential_type === 'bearer_token' && data.token) {
      overrides = { headers: { Authorization: `Bearer ${data.token}` } }
    } else if (data.credential_type === 'signed_cookies') {
      overrides = { credentials: 'include' }
    }
  }
  const adata = await AnnDataStore.open(url, overrides)
  const strata = await StrataStore.fromZarrStore(adata.zarrStore)
  return { strata, adata }
}

export async function resolveGeneIndex(adata: AnnDataStore, label: string): Promise<number | null> {
  const names = await adata.varNames()
  const direct = names.findIndex((n) => n === label)
  if (direct >= 0) return direct
  const cols = await adata.varColumns()
  if (cols.includes('feature_name')) {
    const values = (await adata.varColumn('feature_name')) as ArrayLike<unknown>
    for (let i = 0; i < values.length; i++) {
      if (values[i] === label) return i
    }
  }
  return null
}
