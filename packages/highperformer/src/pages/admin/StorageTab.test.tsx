import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ZarrStore } from '@cbioportal-cell-explorer/zarrstore'
import { datasetAccess } from './openDatasetStores'
import StorageTab from './tabs/StorageTab'
import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminDatasource } from './types'

vi.mock('./openDatasetStores', () => ({ datasetAccess: vi.fn() }))
vi.mock('@cbioportal-cell-explorer/zarrstore', () => ({ ZarrStore: { open: vi.fn() } }))
// The chunk drawing has its own page (/zarr_view); here only its inputs matter.
vi.mock('../../components/ChunkShapeViz', () => ({
  default: (p: { maxWidth?: number }) => <div data-testid="chunk-viz" data-max-width={p.maxWidth} />,
}))

// Values has its own tests; here only what Storage hands it matters.
vi.mock('./tabs/StoreValues', () => ({
  default: (p: { path: string; attrs: Record<string, unknown>; childNames: string[]; url: string }) => (
    <div data-testid="store-values">{`Values for ${p.path} · ${String(p.attrs['encoding-type'] ?? '')} · ${p.childNames.join(',')} · ${p.url}`}</div>
  ),
}))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const datasource = { id: 'src', name: 'S', base_url: 'https://cdn.example' } as AdminDatasource
const dataset = { id: 'i', slug: 'alpha', path: 'a.zarr', is_public: false, name: 'A' } as unknown as AdminDataset

const store = {
  zarrVersion: 3,
  attrs: { 'encoding-type': 'anndata', 'encoding-version': '0.1.0' },
  consolidatedMetadata: {
    X: {
      node_type: 'array',
      shape: [927205, 31815],
      data_type: 'float16',
      chunk_grid: { configuration: { chunk_shape: [927205, 30] } },
      codecs: [{ name: 'sharding_indexed', configuration: { chunk_shape: [927205, 1] } }],
    },
    obs: { node_type: 'group', attributes: { 'encoding-type': 'dataframe', _index: '_index' } },
    'obs/_index': { node_type: 'array', shape: [927205], data_type: 'string', attributes: { 'encoding-type': 'string-array' } },
    'obs/cell_type': { node_type: 'group', attributes: { 'encoding-type': 'categorical' } },
    'obs/cell_type/codes': { node_type: 'array', shape: [927205], data_type: 'int8', chunk_grid: { configuration: { chunk_shape: [927205] } } },
    'obs/cell_type/categories': { node_type: 'array', shape: [12], data_type: 'string', attributes: { 'encoding-type': 'string-array' } },
    uns: { node_type: 'group', attributes: { 'encoding-type': 'dict' } },
    'uns/cell_type_colors': { node_type: 'array', shape: [12], data_type: 'string', attributes: { 'encoding-type': 'string-array' } },
  },
}

const dsStore = { id: 'b', datasource_id: 'src', path: 'new.zarr', is_active: false } as AdminStore
const access = { url: 'https://signed.example/a.zarr', overrides: { headers: { Authorization: 'Bearer t' } } }

async function renderTab() {
  vi.mocked(datasetAccess).mockResolvedValue(access)
  vi.mocked(ZarrStore.open).mockResolvedValue(store as unknown as ZarrStore)
  render(<StorageTab dataset={dataset} datasource={datasource} store={dsStore} />)
  return screen.findByText('Outline')
}

describe('StorageTab', () => {
  it('opens the store with the admin’s access to the dataset, credentials included', async () => {
    await renderTab()
    expect(datasetAccess).toHaveBeenCalledWith('alpha', dataset, datasource, dsStore)
    expect(ZarrStore.open).toHaveBeenCalledWith(access.url, access.overrides)
  })

  it('hands the selected key to Values, with its attributes and children', async () => {
    await renderTab()
    expect(screen.queryByTestId('store-values')).toBeNull()
    fireEvent.click(screen.getByText('Raw tree'))
    const tree = screen.getByRole('tree')
    fireEvent.click(within(tree).getByText('uns'))
    expect(screen.getByTestId('store-values').textContent).toBe(`Values for uns · dict · cell_type_colors · ${access.url}`)
    fireEvent.click(within(tree).getByText('X'))
    expect(screen.getByTestId('store-values').textContent).toBe(`Values for X ·  ·  · ${access.url}`)
  })

  it('sums the store up in one line, with the URL to copy', async () => {
    await renderTab()
    expect(screen.getByText('Zarr v3 · consolidated · anndata 0.1.0')).toBeTruthy()
    expect(screen.getByText(access.url)).toBeTruthy()
    expect(screen.queryByText('Zarr Inspector')).toBeNull()
  })

  it('keeps the raw tree to names, types and shapes; the layout goes in the details', async () => {
    await renderTab()
    fireEvent.click(screen.getByText('Raw tree'))
    const tree = screen.getByRole('tree')
    expect(within(tree).getByText('float16')).toBeTruthy()
    expect(within(tree).getByText('927,205 × 31,815')).toBeTruthy()
    expect(within(tree).queryByText(/shard|inner chunk/)).toBeNull()

    fireEvent.click(within(tree).getByText('X'))
    expect(
      screen.getByText('float16 · 927,205 × 31,815 · shard 927,205 × 30 · inner chunk 927,205 × 1'),
    ).toBeTruthy()
    expect(screen.getByTestId('chunk-viz')).toBeTruthy()
  })

  it('says why a group has no chunk layout', async () => {
    await renderTab()
    fireEvent.click(screen.getByText('Raw tree'))
    fireEvent.click(within(screen.getByRole('tree')).getByText('obs'))
    expect(screen.getByText('This is a group. Select one of its arrays to see its chunk layout.')).toBeTruthy()
  })

  it('outlines the store by AnnData section, one row per column', async () => {
    await renderTab()
    fireEvent.click(screen.getByRole('button', { name: 'obs section' }))
    const obs = screen.getByRole('table', { name: 'obs arrays' })
    const names = within(obs).getAllByRole('row').slice(1).map((r) => r.querySelector('td')?.textContent)
    expect(names).toEqual(['_indexindex', 'cell_type'])
    expect(within(obs).getByText('categorical · 12')).toBeTruthy()
    expect(screen.getByText('1 column · 927,205 rows')).toBeTruthy()
    // Every obs column has the index's length, so there's no Shape column.
    expect(within(obs).queryByRole('columnheader', { name: /Shape/ })).toBeNull()
  })

  it('decodes the whole column in Values when a part of it is selected', async () => {
    await renderTab()
    fireEvent.click(screen.getByRole('button', { name: 'obs section' }))
    fireEvent.click(within(screen.getByRole('table', { name: 'obs arrays' })).getByText('cell_type'))
    expect(screen.getByText('obs/cell_type/codes')).toBeTruthy()
    expect(screen.getByTestId('store-values').textContent).toBe(`Values for obs/cell_type · categorical · codes,categories · ${access.url}`)
  })

  it('decodes a categorical\'s categories as they are stored', async () => {
    await renderTab()
    fireEvent.click(screen.getByRole('button', { name: 'obs section' }))
    fireEvent.click(within(screen.getByRole('table', { name: 'obs arrays' })).getByText('cell_type'))
    fireEvent.click(screen.getByRole('button', { name: 'categories' }))
    expect(screen.getByTestId('store-values').textContent).toBe(`Values for obs/cell_type/categories · string-array ·  · ${access.url}`)
  })

  it('opens a categorical at its codes, with a link to its categories', async () => {
    await renderTab()
    fireEvent.click(screen.getByRole('button', { name: 'obs section' }))
    fireEvent.click(within(screen.getByRole('table', { name: 'obs arrays' })).getByText('cell_type'))
    expect(screen.getByText('obs/cell_type/codes')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'categories' }))
    expect(screen.getByText('obs/cell_type/categories')).toBeTruthy()
  })

  it('searches across sections', async () => {
    await renderTab()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search arrays' }), { target: { value: 'cell' } })
    expect(screen.queryByRole('table', { name: 'X arrays' })).toBeNull()
    expect(screen.getByText('1 of 1 column · 927,205 rows')).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search arrays' }), { target: { value: 'zzz' } })
    expect(screen.getByText('No arrays match “zzz”.')).toBeTruthy()
  })

  it('starts with every section folded, showing its summary; a click unfolds it', async () => {
    await renderTab()
    for (const key of ['X', 'obs', 'uns']) {
      expect(screen.getByRole('button', { name: `${key} section` }).getAttribute('aria-expanded')).toBe('false')
      expect(screen.queryByRole('table', { name: `${key} arrays` })).toBeNull()
    }
    expect(screen.getByText('1 column · 927,205 rows')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'uns section' }))
    expect(screen.getByRole('table', { name: 'uns arrays' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'uns section' }))
    expect(screen.queryByRole('table', { name: 'uns arrays' })).toBeNull()
  })

  it('opens folded sections that have a search match', async () => {
    await renderTab()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search arrays' }), { target: { value: 'colors' } })
    expect(screen.getByRole('table', { name: 'uns arrays' })).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search arrays' }), { target: { value: '' } })
    expect(screen.queryByRole('table', { name: 'uns arrays' })).toBeNull()
  })

  it('unfolds the section of an array opened from the raw tree', async () => {
    await renderTab()
    fireEvent.click(screen.getByText('Raw tree'))
    const tree = screen.getByRole('tree')
    const unsNode = within(tree).getByText('uns').closest('.ant-tree-treenode')!
    fireEvent.click(unsNode.querySelector('.ant-tree-switcher')!)
    fireEvent.click(within(tree).getByText('cell_type_colors'))
    fireEvent.click(screen.getByText('Outline'))
    expect(screen.getByRole('table', { name: 'uns arrays' })).toBeTruthy()
  })

  it('shows why the store could not be opened', async () => {
    vi.mocked(datasetAccess).mockRejectedValue(new Error('Dataset access was refused'))
    render(<StorageTab dataset={dataset} datasource={datasource} store={dsStore} />)
    expect(await screen.findByText('Dataset access was refused')).toBeTruthy()
  })
})
