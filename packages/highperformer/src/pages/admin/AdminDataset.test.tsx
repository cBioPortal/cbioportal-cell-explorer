import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import AdminDataset from './AdminDataset'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset as DatasetT } from './types'
import { refreshMetadata } from './saveDataset'

vi.mock('./saveDataset', async (orig) => ({ ...(await orig<object>()), refreshMetadata: vi.fn() }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})

afterEach(cleanup)

function dataset(overrides: Partial<DatasetT>): DatasetT {
  return {
    id: 'id',
    datasource_id: 'src',
    collection_id: 'c1',
    name: 'Alpha Atlas',
    slug: 'alpha',
    path: 'a/b.zarr',
    description: 'desc here',
    is_public: true,
    required_roles: [],
    prompt_addendum: null,
    default_view: null,
    chat_enabled: true,
    anonymous_chat: false,
    mcp_enabled: false,
    facet_columns: {},
    metadata: null,
    ...overrides,
  }
}

function renderAt(url: string, datasets: DatasetT[], replaceDataset: (d: DatasetT) => void = () => {}) {
  const value: AdminData = {
    status: 'ready',
    replaceDataset,
    reload: async () => {},
    filters: [],
    saving: new Set<string>(),
    setSaving: () => {},
    datasets,
    collections: [{ id: 'c1', name: 'Coll One' } as AdminData['collections'][number]],
    datasources: [{ id: 'src', name: 'Src Name', base_url: 'https://cdn.example/root' } as AdminData['datasources'][number]],
    facets: [],
  }
  render(
    <MemoryRouter initialEntries={[url]}>
      <AdminDataContext.Provider value={value}>
        <Routes>
          <Route path="/admin/datasets/:slug" element={<AdminDataset />} />
        </Routes>
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

type Metadata = NonNullable<DatasetT['metadata']>

function metadata(overrides: Partial<Metadata> = {}): Metadata {
  return {
    n_obs: 373000,
    n_vars: 21000,
    zarr_version: 3,
    obsm_keys: ['X_pca', 'X_umap'],
    obs_columns: [],
    var_columns: [],
    layers: [],
    x_dtype: 'float32',
    x_encoding: 'dense',
    strata: { schema_version: '1', atomic: null, coarse: [{ slug: 'a', axes: ['a'], n_strata: 2 }, { slug: 'b', axes: ['b'], n_strata: 3 }] },
    fetched_at: '2026-12-01T00:00:00',
    last_attempt_at: '2026-12-01T00:00:00',
    status: 'ok',
    error: null,
    ...overrides,
  } as Metadata
}

describe('AdminDataset', () => {
  it('shows not-found for unknown slug', () => {
    renderAt('/admin/datasets/nope', [dataset({})])
    expect(screen.getByText('No dataset with slug nope')).toBeTruthy()
  })

  it('heads the page with collection, short name and slug', () => {
    renderAt('/admin/datasets/alpha', [dataset({ name: 'Coll One — All Cells' })])
    expect(screen.getByRole('link', { name: 'Coll One' }).getAttribute('href')).toBe('/admin?q=Coll%20One')
    expect(screen.getByRole('heading', { name: 'All Cells' })).toBeTruthy()
    expect(screen.getAllByText('alpha').length).toBeGreaterThan(0)
  })

  it('links back to the datasets list', () => {
    renderAt('/admin/datasets/alpha', [dataset({})])
    const back = screen.getByRole('link', { name: 'Datasets' })
    expect(back.querySelector('.anticon-arrow-left')).toBeTruthy()
    expect(back.getAttribute('href')).toBe('/admin')
  })

  it('summarises size and health in the header', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    const header = screen.getByTestId('dataset-header')
    expect(within(header).getByText(/373K cells/)).toBeTruthy()
    expect(within(header).getByText(/21K genes/)).toBeTruthy()
    expect(within(header).getByText(/2 strata tables/)).toBeTruthy()
    expect(within(header).getByLabelText('Harvested')).toBeTruthy()
  })

  it('marks a private dataset in the header with its roles', () => {
    renderAt('/admin/datasets/alpha', [dataset({ is_public: false, required_roles: ['lab', 'core'], metadata: metadata() })])
    const header = screen.getByTestId('dataset-header')
    expect(within(header).getByLabelText('Private: lab, core')).toBeTruthy()
    expect(within(header).getByText('Private · lab, core')).toBeTruthy()
  })

  it('says nothing about access in the header for a public dataset', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    expect(within(screen.getByTestId('dataset-header')).queryByText(/Private/)).toBeNull()
  })

  it('says never harvested for a dataset with no metadata', () => {
    renderAt('/admin/datasets/alpha', [dataset({})])
    expect(within(screen.getByTestId('dataset-header')).getByText(/Never harvested/)).toBeTruthy()
  })

  it('puts a harvest error in a banner under the header', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata({ status: 'error', error: 'store unreachable' }) })])
    expect(screen.getByText('Harvest failed')).toBeTruthy()
    expect(screen.getByText('store unreachable')).toBeTruthy()
  })

  it('says just "no strata" in the header for a dataset without strata', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata({ strata: { schema_version: null, atomic: null, coarse: [] } as never }) })])
    const header = screen.getByTestId('dataset-header')
    expect(within(header).getByText('no strata')).toBeTruthy()
    expect(within(header).queryByText('none')).toBeNull()
  })

  it('renders without duplicate React keys', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    expect(spy.mock.calls.some((c) => String(c[0]).includes('same key'))).toBe(false)
    spy.mockRestore()
  })

  it('refreshes metadata from the Harvest card and shows the result', async () => {
    const fresh = dataset({ metadata: metadata({ fetched_at: '2026-12-13T00:00:00' }) })
    vi.mocked(refreshMetadata).mockResolvedValueOnce(fresh)
    const replace = vi.fn()
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })], replace)
    fireEvent.click(screen.getByRole('button', { name: /Refresh metadata/ }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith(fresh))
    expect(refreshMetadata).toHaveBeenCalledWith('alpha')
  })

  it('shows the error when a metadata refresh fails', async () => {
    vi.mocked(refreshMetadata).mockRejectedValueOnce(new Error('Refresh failed (500) (ref r-abc)'))
    const replace = vi.fn()
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })], replace)
    fireEvent.click(screen.getByRole('button', { name: /Refresh metadata/ }))
    expect(await screen.findByText('Refresh failed (500) (ref r-abc)')).toBeTruthy()
    expect(replace).not.toHaveBeenCalled()
  })

  it('offers a metadata refresh where the Strata tab says strata are unknown', () => {
    renderAt('/admin/datasets/alpha?tab=strata', [dataset({ metadata: metadata({ strata: null }) })])
    expect(screen.getByRole('button', { name: /Refresh metadata/ })).toBeTruthy()
  })

  it('shows storage with the full URL', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    expect(screen.getByRole('link', { name: 'Src Name' }).getAttribute('href')).toBe('/admin/datasources?open=src')
    expect(screen.getByText('https://cdn.example/root/a/b.zarr')).toBeTruthy()
    expect(screen.getByText('zarr v3 · float32 · dense')).toBeTruthy()
  })

  it('lists embeddings and private roles', () => {
    renderAt('/admin/datasets/alpha', [dataset({ is_public: false, required_roles: ['lab'], metadata: metadata() })])
    expect(screen.getByText('X_pca, X_umap')).toBeTruthy()
    expect(screen.getByText('Private')).toBeTruthy()
    expect(screen.getByText('lab')).toBeTruthy()
  })

  it('links to the viewer', () => {
    renderAt('/admin/datasets/alpha', [dataset({})])
    expect(screen.getByText('Open in viewer').closest('a')!.getAttribute('href')).toBe('/view?dataset=alpha')
  })

  it('shows editable switches for chat, anonymous chat and MCP on the overview', () => {
    renderAt('/admin/datasets/alpha', [dataset({ chat_enabled: true, anonymous_chat: false, mcp_enabled: true })])
    const checked = (name: string) => screen.getByRole('switch', { name }).getAttribute('aria-checked')
    expect(checked('Chat')).toBe('true')
    expect(checked('Anonymous chat')).toBe('false')
    expect(checked('MCP')).toBe('true')
  })

  it('offers addendum and default view editing on the overview', () => {
    renderAt('/admin/datasets/alpha', [dataset({})])
    expect(screen.getByRole('button', { name: 'Edit addendum' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Edit JSON' })).toBeTruthy()
  })

  it('opens the overview for old info and config tab links', () => {
    renderAt('/admin/datasets/alpha?tab=config', [dataset({ prompt_addendum: 'Be terse please' })])
    expect(screen.getByText('Be terse please')).toBeTruthy()
    expect(screen.getByText('None (viewer defaults)')).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Overview', selected: true })).toBeTruthy()
  })

  it('shows default view JSON when set', () => {
    renderAt('/admin/datasets/alpha', [dataset({ default_view: { embedding: 'X_umap', pointSize: 3 } })])
    expect(screen.getByText(/"embedding": "X_umap"/)).toBeTruthy()
    expect(screen.getByText('embedding')).toBeTruthy()
  })
})
