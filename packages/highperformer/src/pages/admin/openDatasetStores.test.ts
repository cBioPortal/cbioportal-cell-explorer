import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../api'
import { datasetAccess } from './openDatasetStores'
import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminDatasource } from './types'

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
