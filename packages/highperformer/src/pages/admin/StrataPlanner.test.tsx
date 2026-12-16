import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { DatasetStores } from './openDatasetStores'
import { addStore, type AdminStore } from './storesApi'
import StrataPlanner from './tabs/StrataPlanner'
import type { AdminDataset } from './types'

vi.mock('./storesApi', () => ({ addStore: vi.fn() }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const metadata = (strata: unknown = { schema_version: null, atomic: null, coarse: [] }) =>
  ({
    n_obs: 5, n_vars: 100, obsm_keys: [], fetched_at: '2026-12-01T00:00:00Z', status: 'ok', strata,
    obs_columns: [
      { name: 'cell_type', dtype: 'categorical', cardinality: 3, values: ['T', 'B', 'NK'] },
      { name: 'n_genes', dtype: 'numeric' },
    ],
  }) as unknown as AdminStore['metadata']
const store = (m = metadata()): AdminStore => ({
  id: 's1', datasource_id: 'src', path: 'group/ds.zarr', label: null, version: 1, is_active: true, last_live_at: null, created_at: '', metadata: m, explorable_problems: [], descriptors: null, bindings: [], default_view: null,
})
const dataset = { slug: 'alpha' } as AdminDataset

function opener(codes: number[]) {
  const obsCodes = vi.fn(async () => ({ codes: Int32Array.from(codes), categories: ['T', 'B', 'NK'] }))
  return { obsCodes, openStores: async () => ({ adata: { obsCodes } }) as unknown as DatasetStores }
}

async function pickCellType() {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Grouping columns' }))
  fireEvent.click(await screen.findByTitle('cell_type (3 values)'))
}

describe('StrataPlanner', () => {
  it('counts the picked columns and shows the result', async () => {
    const { openStores } = opener([0, 1, 2, 2, 2])
    render(<StrataPlanner dataset={dataset} store={store()} mode="new" openStores={openStores} onStoreAdded={() => {}} />)
    await pickCellType()
    fireEvent.click(screen.getByRole('button', { name: /Count groups/ }))
    expect(await screen.findByText('3 groups')).toBeTruthy()
    expect(screen.getByText('3 under 10 cells')).toBeTruthy()
    expect(screen.getByText(/Build memory: about/)).toBeTruthy()
  })

  it('exports strata.yaml for the plan', async () => {
    const { openStores } = opener([0, 1, 2, 2, 2])
    render(<StrataPlanner dataset={dataset} store={store()} mode="new" openStores={openStores} onStoreAdded={() => {}} />)
    await pickCellType()
    fireEvent.click(screen.getByRole('button', { name: /Count groups/ }))
    await screen.findByText('3 groups')
    expect(screen.getByText(/- "cell_type"/)).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Cirro' })).toBeTruthy()
  })

  it('a column with too many missing values blocks the export', async () => {
    const { openStores } = opener([0, -1, -1])
    render(<StrataPlanner dataset={dataset} store={store()} mode="new" openStores={openStores} onStoreAdded={() => {}} />)
    await pickCellType()
    fireEvent.click(screen.getByRole('button', { name: /Count groups/ }))
    expect(await screen.findByText('cell_type: 67% of cells have no value (build-strata allows 5%).')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add as store' }).hasAttribute('disabled')).toBe(true)
  })

  it('shortcut mode counts from the grouping table and offers no Cirro values', async () => {
    const { obsCodes, openStores } = opener([])
    const strata = { schema_version: '1', atomic: { axes: ['cell_type', 'donor'], n_strata: 3 }, coarse: [] }
    const counts = { stratumKeys: [['T', 'a'], ['T', 'b'], ['B', 'a']], nCells: [5, 20, 3] }
    render(<StrataPlanner dataset={dataset} store={store(metadata(strata))} mode="shortcut" counts={counts} openStores={openStores} onStoreAdded={() => {}} />)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Shortcut table columns' }))
    fireEvent.click(await screen.findByTitle('cell_type'))
    fireEvent.click(screen.getByRole('button', { name: 'Add shortcut table' }))
    expect(await screen.findByText('2 groups')).toBeTruthy()
    expect(screen.getByText('1 under 10 cells')).toBeTruthy()
    expect(screen.getByText(/add_coarse_only: true/)).toBeTruthy()
    expect(screen.queryByRole('tab', { name: 'Cirro' })).toBeNull()
    expect(obsCodes).not.toHaveBeenCalled()
  })

  it('Add as store adds the new path, copying the selected store, and opens it', async () => {
    vi.mocked(addStore).mockResolvedValue({ data: { ...store(), id: 'new', is_active: false } })
    const onStoreAdded = vi.fn()
    const { openStores } = opener([0, 1, 2, 2, 2])
    const draft = { ...store(), id: 'draft', is_active: false }
    render(<StrataPlanner dataset={dataset} store={draft} mode="new" openStores={openStores} onStoreAdded={onStoreAdded} />)
    await pickCellType()
    fireEvent.click(screen.getByRole('button', { name: /Count groups/ }))
    await screen.findByText('3 groups')
    expect((screen.getByLabelText('New store path') as HTMLInputElement).value).toBe('group/ds-strata.zarr')
    fireEvent.click(screen.getByRole('button', { name: 'Add as store' }))
    await waitFor(() => expect(onStoreAdded).toHaveBeenCalledWith('new'))
    expect(addStore).toHaveBeenCalledWith('alpha', {
      datasource_id: 'src', path: 'group/ds-strata.zarr', label: 'with strata', copy_from: 'draft',
    })
  })
})
