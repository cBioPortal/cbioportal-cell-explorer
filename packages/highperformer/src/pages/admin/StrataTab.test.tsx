import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { openDatasetStores } from './openDatasetStores'
import StrataTab from './tabs/StrataTab'
import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminDatasource } from './types'

vi.mock('./openDatasetStores', () => ({
  openDatasetStores: vi.fn(),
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

const activeStore = { id: 'a', datasource_id: 'src', path: 'a.zarr', is_active: true } as unknown as AdminStore

/** The tab's props: the store carries the summary. */
function props(dataset: AdminDataset) {
  return { dataset, datasource, store: { ...activeStore, metadata: dataset.metadata } as AdminStore }
}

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

// Raw cells matching the grouping table above: 50 B·d1, 30 T·d1, 3 T·d2.
// MYCN: 40 of the B cells at 2.5 (sum 100); 3 of the T·d1 cells at 1 (sum 3).
const rawCells = [
  ...Array.from({ length: 50 }, (_, i) => ({ ct: 'B', donor: 'd1', mycn: i < 40 ? 2.5 : 0 })),
  ...Array.from({ length: 30 }, (_, i) => ({ ct: 'T', donor: 'd1', mycn: i < 3 ? 1 : 0 })),
  ...Array.from({ length: 3 }, () => ({ ct: 'T', donor: 'd2', mycn: 0 })),
  // Reversed: cells come in a different order from the grouping table's rows,
  // so the sums only come out right if gene rows are matched by label.
].reverse()

function mockStores() {
  return {
    strata: {
      readStrataCounts: vi.fn((table: string) => Promise.resolve(counts[table])),
    },
    adata: {
      obsColumn: vi.fn(async (name: 'ct' | 'donor') => rawCells.map((c) => c[name])),
      varNames: vi.fn(async () => ['G0', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'MYCN']),
      varColumns: vi.fn(async () => [] as string[]),
      varColumn: vi.fn(),
      geneExpression: vi.fn(async () => Float32Array.from(rawCells.map((c) => c.mycn))),
    },
  }
}

const both = {
  schema_version: '1.0',
  atomic: { axes: ['ct', 'donor'], n_strata: 3 },
  coarse: [{ slug: 'ct', axes: ['ct'], n_strata: 2 }],
}

const tree = () => screen.getByTestId('strata-explorer')
const topRows = () => within(tree()).getAllByRole('row').slice(1).map((r) => r.textContent)
const rowOf = (label: string) => within(tree()).getByText(label).closest('tr')!

/** Type into the gene search and pick the first suggestion, like in the viewer. */
async function pickGene(text: string) {
  const box = screen.getByRole('combobox', { name: 'Gene' })
  fireEvent.focus(box)
  fireEvent.change(box, { target: { value: text } })
  const option = await waitFor(() => {
    const o = document.querySelector<HTMLElement>('.ant-select-dropdown .ant-select-item-option')
    if (!o) throw new Error('no suggestions yet')
    return o
  })
  fireEvent.click(option)
}

beforeEach(() => {
  vi.mocked(openDatasetStores).mockReset()
})

describe('StrataTab', () => {
  it('shows unknown state', () => {
    render(<StrataTab {...props(ds(null))} />)
    expect(screen.getByText('Unknown: not harvested yet, or the strata read failed. Use Refresh metadata on the Overview tab, then check the server logs.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /refresh/i })).toBeNull()
  })

  it('points an inactive store to the Overview Refresh too', () => {
    const d = ds(null)
    render(<StrataTab {...props(d)} store={{ ...activeStore, is_active: false, metadata: d.metadata } as AdminStore} />)
    expect(screen.getByText('Unknown: not harvested yet, or the strata read failed. Use Refresh metadata on the Overview tab, then check the server logs.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /refresh/i })).toBeNull()
  })

  it("opens the store with its recorded gene symbol column", async () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    const store = {
      ...props(ds(both)).store,
      descriptors: { detected: null, overrides: {}, effective: { gene_symbol_column: 'feature_name' } },
    } as unknown as AdminStore
    render(<StrataTab {...props(ds(both))} store={store} />)
    await waitFor(() => expect(openDatasetStores).toHaveBeenCalled())
    expect(vi.mocked(openDatasetStores).mock.calls[0][4]).toBe('feature_name')
  })

  it('shows none state', () => {
    render(<StrataTab {...props(ds({ schema_version: '1.0', atomic: null, coarse: [] }))} />)
    expect(screen.getByText('No strata tables. Grouped questions about this dataset scan the raw data.')).toBeTruthy()
  })

  it('titles its sections plainly', () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    render(<StrataTab {...props(ds(both))} />)
    expect(screen.getByText('Strata tables')).toBeTruthy()
    expect(screen.queryByText(/schema/)).toBeNull()
    expect(screen.getByText('Chat query performance')).toBeTruthy()
    expect(screen.getAllByText('Groups').some((el) => el.closest('.ant-card-head-title'))).toBe(true)
    // The tables list and the flat list of groups are gone: the diagram and the tree cover them.
    expect(screen.queryByTestId('strata-tables')).toBeNull()
    expect(screen.queryByTestId('strata-groups')).toBeNull()
  })

  it('puts Groups right under the diagram that drives it, before Chat query performance', () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    const { container } = render(<StrataTab {...props(ds(both))} />)
    const titles = Array.from(container.querySelectorAll('.ant-card-head-title')).map((t) => t.textContent ?? '')
    expect(titles.map((t) => t.replace(/^(Strata tables|Groups).*/, '$1'))).toEqual([
      'Strata tables',
      'Groups',
      'Chat query performance',
    ])
  })

  it('shows the groups of the first grouping column on open, under StrictMode', async () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    render(<StrictMode><StrataTab {...props(ds(both))} /></StrictMode>)
    await waitFor(() => expect(topRows()).toEqual([expect.stringContaining('B'), expect.stringContaining('T')]))
    expect(within(rowOf('B')).getByText('50')).toBeTruthy()
    expect(within(rowOf('T')).getByText('33')).toBeTruthy()
  })

  it('groups by a shortcut table’s columns when its box is clicked', async () => {
    const stores = mockStores()
    vi.mocked(openDatasetStores).mockResolvedValue(stores as never)
    const withDonor = { ...both, coarse: [...both.coarse, { slug: 'donor', axes: ['donor'], n_strata: 2 }] }
    render(<StrataTab {...props(ds(withDonor))} />)
    await waitFor(() => expect(topRows()[0]).toContain('B'))
    fireEvent.click(screen.getByRole('button', { name: 'Shortcut table donor, 2 rows' }))
    await waitFor(() => expect(topRows()[0]).toContain('d1'))
    expect(within(rowOf('d1')).getByText('80')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Shortcut table donor, 2 rows' }).getAttribute('aria-pressed')).toBe('true')
    // Only the grouping table is read: every grouping is summed from it.
    expect(stores.strata.readStrataCounts).toHaveBeenCalledTimes(1)
    expect(stores.strata.readStrataCounts).toHaveBeenCalledWith('atomic', expect.anything())
  })

  it('says in the Groups header which table it is showing', async () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    render(<StrataTab {...props(ds(both))} />)
    const source = () => screen.getByTestId('groups-source').textContent
    // Default: grouped by ct, which is a shortcut table here.
    expect(source()).toBe('Shortcut table · ct')
    fireEvent.click(screen.getByRole('button', { name: /^Grouping table/ }))
    expect(source()).toBe('Grouping table')
    // donor alone isn't a stored table.
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Group by' }))
    fireEvent.click(within(document.querySelector('.ant-select-dropdown') as HTMLElement).getByTitle('ct'))
    expect(source()).toBe('Custom grouping')
  })

  it('adds a looked-up gene’s mean and % above 0 to the groups, read from the raw data', async () => {
    const stores = mockStores()
    vi.mocked(openDatasetStores).mockResolvedValue(stores as never)
    render(<StrataTab {...props(ds(both))} />)
    await waitFor(() => expect(topRows()[0]).toContain('B'))
    await pickGene('MYC')
    await waitFor(() => expect(within(tree()).getByRole('columnheader', { name: 'MYCN mean' })).toBeTruthy())
    // B: 100 / 50 cells = 2.00, 40 / 50 = 80%. T: 3 / 33 = 0.09, 3 / 33 = 9%.
    expect(within(rowOf('B')).getByText('2.00')).toBeTruthy()
    expect(within(rowOf('B')).getByText('80%')).toBeTruthy()
    expect(within(rowOf('T')).getByText('0.09')).toBeTruthy()
    expect(within(rowOf('T')).getByText('9%')).toBeTruthy()
    expect(stores.adata.geneExpression).toHaveBeenCalledWith('MYCN', expect.anything())
    fireEvent.click(document.querySelector('.ant-tag-close-icon')!)
    expect(within(tree()).queryByRole('columnheader', { name: 'MYCN mean' })).toBeNull()
  })

  it('drops the previous gene’s columns as soon as another gene is picked', async () => {
    const stores = mockStores()
    const first = Float32Array.from(rawCells.map((c) => c.mycn))
    stores.adata.geneExpression = vi
      .fn()
      .mockResolvedValueOnce(first)
      .mockReturnValueOnce(new Promise(() => {})) // the second gene never arrives
    vi.mocked(openDatasetStores).mockResolvedValue(stores as never)
    render(<StrataTab {...props(ds(both))} />)
    await waitFor(() => expect(topRows()[0]).toContain('B'))
    await pickGene('MYCN')
    await waitFor(() => expect(within(tree()).getByRole('columnheader', { name: 'MYCN mean' })).toBeTruthy())
    await pickGene('G1')
    await waitFor(() => expect(within(tree()).queryByRole('columnheader', { name: 'MYCN mean' })).toBeNull())
  })

  it('has no Groups table without a grouping table, and says why', () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    render(<StrataTab {...props(ds({ schema_version: '1.0', atomic: null, coarse: [{ slug: 'ct', axes: ['ct'], n_strata: 2 }] }))} />)
    expect(screen.queryByTestId('strata-explorer')).toBeNull()
    expect(screen.getByText('Exploring groups and looking up genes needs the grouping table')).toBeTruthy()
  })

  it('says what picking a gene reads', async () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    render(<StrataTab {...props(ds(both))} />)
    expect(screen.getByText(/Pick a gene to add its mean and % of cells above 0\. It reads that gene for every cell\./)).toBeTruthy()
  })

  it('warns when a looked-up gene is zero in every cell, e.g. filtered out', async () => {
    const stores = mockStores()
    stores.adata.geneExpression = vi.fn(async () => new Float32Array(rawCells.length))
    vi.mocked(openDatasetStores).mockResolvedValue(stores as never)
    render(<StrataTab {...props(ds(both))} />)
    await waitFor(() => expect(topRows()[0]).toContain('B'))
    await pickGene('MYCN')
    expect(await screen.findByText('MYCN is 0 in every cell of this dataset; it may be marked as filtered out.')).toBeTruthy()
    expect(within(tree()).getByRole('columnheader', { name: 'MYCN mean' })).toBeTruthy()
  })

  it('suggests nothing for a gene the dataset doesn’t have', async () => {
    vi.mocked(openDatasetStores).mockResolvedValue(mockStores() as never)
    render(<StrataTab {...props(ds(both))} />)
    const box = screen.getByRole('combobox', { name: 'Gene' })
    fireEvent.focus(box)
    fireEvent.change(box, { target: { value: 'NOPE' } })
    // Wait for the gene list to load, then check it really matched nothing.
    expect(await screen.findByText('No matching genes')).toBeTruthy()
    expect(document.querySelector('.ant-select-dropdown .ant-select-item-option')).toBeNull()
  })

  it('shows an open error in the Groups section and retries', async () => {
    vi.mocked(openDatasetStores)
      .mockRejectedValueOnce(new Error('credential mint failed'))
      .mockResolvedValue(mockStores() as never)
    render(<StrataTab {...props(ds(both))} />)
    await waitFor(() => expect(screen.getByText(/credential mint failed/)).toBeTruthy())
    expect(screen.getByText('Strata tables')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(topRows()[0]).toContain('B'))
  })
})
