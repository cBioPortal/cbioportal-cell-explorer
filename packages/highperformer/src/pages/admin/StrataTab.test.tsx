import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { openDatasetStores, resolveGeneIndex } from './openDatasetStores'
import StrataTab from './tabs/StrataTab'
import type { AdminDataset, AdminDatasource } from './types'

vi.mock('./openDatasetStores', () => ({
  openDatasetStores: vi.fn(),
  resolveGeneIndex: vi.fn(),
}))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const datasource = { id: 'src', name: 'S', base_url: 'https://cdn.example' } as AdminDatasource

function ds(strata: unknown): AdminDataset {
  return {
    id: 'i', slug: 'alpha', path: 'a.zarr', is_public: true, name: 'A',
    metadata: strata === undefined ? null : { obs_columns: [], strata },
  } as unknown as AdminDataset
}

const counts: Record<string, { axes: string[]; stratumKeys: string[][]; nCells: Int32Array }> = {
  atomic: { axes: ['ct', 'donor'], stratumKeys: [['B', 'd1'], ['T', 'd1'], ['T', 'd2']], nCells: new Int32Array([50, 30, 3]) },
  ct: { axes: ['ct'], stratumKeys: [['B'], ['T']], nCells: new Int32Array([50, 33]) },
}

const atomicGene = {
  axes: ['ct', 'donor'],
  stratumKeys: [['B', 'd1'], ['T', 'd1'], ['T', 'd2']],
  nCells: new Int32Array([50, 30, 3]),
  sumX: new Float32Array([100, 3, 0]),
  nnz: new Int32Array([40, 3, 0]),
}

function mockStores() {
  return {
    strata: {
      readStrataCounts: vi.fn((table: string) => Promise.resolve(counts[table])),
      readAtomicGenes: vi.fn(() => Promise.resolve(atomicGene)),
    },
    adata: {},
  }
}

const both = {
  schema_version: '1.0',
  atomic: { axes: ['ct', 'donor'], n_strata: 3 },
  coarse: [{ slug: 'ct', axes: ['ct'], n_strata: 2 }],
}

const groups = () => screen.getByTestId('strata-groups')

beforeEach(() => {
  vi.mocked(openDatasetStores).mockReset()
  vi.mocked(resolveGeneIndex).mockReset()
})

describe('StrataTab', () => {
  it('shows unknown state', () => {
    render(<StrataTab dataset={ds(null)} datasource={datasource} />)
    expect(screen.getByText('Unknown: not harvested yet, or the strata read failed. Run a metadata refresh, then check the server logs.')).toBeTruthy()
  })

  it('shows none state', () => {
    render(<StrataTab dataset={ds({ schema_version: '1.0', atomic: null, coarse: [] })} datasource={datasource} />)
    expect(screen.getByText('No strata tables. Grouped questions about this dataset scan the raw data.')).toBeTruthy()
  })

  it('summarises the tables', () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    render(<StrataTab dataset={ds(both)} datasource={datasource} />)
    expect(screen.getByText('Schema 1.0 · atomic + 1 coarse table')).toBeTruthy()
    const list = screen.getByTestId('strata-tables')
    expect(within(list).getByText('ct, donor')).toBeTruthy()
    expect(within(list).getByText('3 groups')).toBeTruthy()
  })

  it('loads the first table’s group sizes on open, under StrictMode', async () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    render(<StrictMode><StrataTab dataset={ds(both)} datasource={datasource} /></StrictMode>)
    await waitFor(() => expect(within(groups()).getByText('B · d1')).toBeTruthy())
    expect(within(groups()).getByText('50')).toBeTruthy()
  })

  it('loads another table when it is chosen', async () => {
    const stores = mockStores()
    vi.mocked(openDatasetStores).mockResolvedValue(stores as never)
    render(<StrataTab dataset={ds(both)} datasource={datasource} />)
    await waitFor(() => expect(within(groups()).getByText('B · d1')).toBeTruthy())
    fireEvent.click(within(screen.getByTestId('strata-tables')).getAllByText('ct')[0])
    await waitFor(() => expect(within(groups()).getByText('33')).toBeTruthy())
    expect(stores.strata.readStrataCounts).toHaveBeenLastCalledWith('ct', expect.anything())
    expect(within(groups()).queryByText('B · d1')).toBeNull()
  })

  it('adds mean and fraction columns for a looked-up gene, and keeps them across tables', async () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    vi.mocked(resolveGeneIndex).mockResolvedValue(7)
    render(<StrataTab dataset={ds(both)} datasource={datasource} />)
    await waitFor(() => expect(within(groups()).getByText('B · d1')).toBeTruthy())
    fireEvent.change(screen.getByPlaceholderText('Gene'), { target: { value: 'MYCN' } })
    fireEvent.click(screen.getByRole('button', { name: 'Look up' }))
    await waitFor(() => expect(within(groups()).getByText('MYCN mean')).toBeTruthy())
    expect(within(groups()).getByText('2.000')).toBeTruthy()
    expect(within(groups()).getByText('0.800')).toBeTruthy()

    fireEvent.click(within(screen.getByTestId('strata-tables')).getAllByText('ct')[0])
    // T rolls up 30 + 3 cells: mean 3/33, fraction 3/33.
    await waitFor(() => expect(within(groups()).getAllByText('0.091')).toHaveLength(2))
  })

  it('lets you explore the grouping table, loaded from its counts', async () => {
    const stores = mockStores()
    vi.mocked(openDatasetStores).mockResolvedValue(stores as never)
    render(<StrataTab dataset={ds(both)} datasource={datasource} />)
    const explorer = await screen.findByTestId('strata-explorer')
    await waitFor(() => expect(within(explorer).getAllByText('ct').length).toBeGreaterThan(0))
    expect(stores.strata.readStrataCounts).toHaveBeenCalledWith('atomic', expect.anything())
  })

  it('has no explorer without a grouping table', () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    render(<StrataTab dataset={ds({ schema_version: '1.0', atomic: null, coarse: [{ slug: 'ct', axes: ['ct'], n_strata: 2 }] })} datasource={datasource} />)
    expect(screen.queryByTestId('strata-explorer')).toBeNull()
  })

  it('says when a gene is not found', async () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    vi.mocked(resolveGeneIndex).mockResolvedValue(null)
    render(<StrataTab dataset={ds(both)} datasource={datasource} />)
    fireEvent.change(screen.getByPlaceholderText('Gene'), { target: { value: 'NOPE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Look up' }))
    expect(await screen.findByText('Gene NOPE not found')).toBeTruthy()
  })

  it('disables gene lookup for coarse-only', () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    render(<StrataTab dataset={ds({ schema_version: '1.0', atomic: null, coarse: [{ slug: 'ct', axes: ['ct'], n_strata: 2 }] })} datasource={datasource} />)
    expect(screen.getByText('Gene lookup needs the atomic table')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Look up' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows an open error, keeps the summary, and retries', async () => {
    vi.mocked(openDatasetStores)
      .mockRejectedValueOnce(new Error('credential mint failed'))
      .mockResolvedValue(mockStores() as never)
    render(<StrataTab dataset={ds(both)} datasource={datasource} />)
    await waitFor(() => expect(screen.getByText(/credential mint failed/)).toBeTruthy())
    expect(screen.getByText('3 groups')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(within(groups()).getByText('B · d1')).toBeTruthy())
  })
})
