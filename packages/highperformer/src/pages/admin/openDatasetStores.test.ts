import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../api'
import { AnnDataStore, StrataStore } from '@cbioportal-cell-explorer/zarrstore'
import { datasetAccess, openDatasetStores } from './openDatasetStores'
import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminDatasource } from './types'

vi.mock('@cbioportal-cell-explorer/zarrstore', () => ({
  AnnDataStore: { open: vi.fn() },
  StrataStore: { fromZarrStore: vi.fn(async () => ({})) },
}))
vi.mock('../../api', () => ({ api: { POST: vi.fn() } }))

const datasource = { id: 'src', base_url: 'https://cdn.example' } as AdminDatasource
const priv = { slug: 'alpha', is_public: false } as AdminDataset
const pub = { slug: 'alpha', is_public: true } as AdminDataset
const store = (o: Partial<AdminStore>) => ({ id: 's1', path: 'new.zarr', is_active: false, ...o }) as AdminStore

beforeEach(() => {
  vi.mocked(api.POST).mockReset()
  vi.mocked(api.POST).mockResolvedValue({ data: { url: 'https://signed/x', credential_type: 'bearer_token', token: 't' } } as never)
})

describe('datasetAccess', () => {
  it('public store uses the datasource and the store path', async () => {
    expect(await datasetAccess('alpha', pub, datasource, store({}))).toEqual({ url: 'https://cdn.example/new.zarr' })
    expect(api.POST).not.toHaveBeenCalled()
  })

  it('private inactive store requests access with store query', async () => {
    const a = await datasetAccess('alpha', priv, datasource, store({}))
    expect(api.POST).toHaveBeenCalledWith('/api/datasets/{slug}/access', {
      params: { path: { slug: 'alpha' }, query: { store: 's1' } },
    })
    expect(a.overrides).toEqual({ headers: { Authorization: 'Bearer t' } })
  })

  it('active store requests access without store query', async () => {
    await datasetAccess('alpha', priv, datasource, store({ is_active: true }))
    expect(api.POST).toHaveBeenCalledWith('/api/datasets/{slug}/access', { params: { path: { slug: 'alpha' } } })
  })
})

describe('openDatasetStores', () => {
  const open = async (symbolColumn?: string | null) => {
    const adata = { zarrStore: {}, setGeneSymbolColumn: vi.fn() }
    vi.mocked(AnnDataStore.open).mockResolvedValue(adata as never)
    await openDatasetStores('alpha', pub, datasource, store({}), symbolColumn)
    return adata
  }

  it('names genes by the given column', async () => {
    expect((await open('feature_name')).setGeneSymbolColumn).toHaveBeenCalledWith('feature_name')
    expect(StrataStore.fromZarrStore).toHaveBeenCalled()
  })

  it('uses the var index when no column is given', async () => {
    expect((await open()).setGeneSymbolColumn).toHaveBeenCalledWith(null)
  })
})
