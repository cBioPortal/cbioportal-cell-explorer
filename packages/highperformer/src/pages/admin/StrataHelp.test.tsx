import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import StrataHelp from './tabs/StrataHelp'
import type { AdminDataset } from './types'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const columns = [
  { name: 'cell_type', dtype: 'categorical', cardinality: 3 },
  { name: 'donor_id', dtype: 'categorical', cardinality: 4 },
  { name: 'Phase', dtype: 'categorical', cardinality: 2 },
  { name: 'n_counts', dtype: 'numeric' },
]
function ds(strata: unknown): AdminDataset {
  return { metadata: { n_obs: 373000, n_vars: 21000, obs_columns: columns, strata } } as unknown as AdminDataset
}
const strata = {
  schema_version: '1',
  atomic: { axes: ['cell_type', 'donor_id'], n_strata: 3 },
  coarse: [{ slug: 'cell_type', axes: ['cell_type'], n_strata: 3 }],
}
const counts = { stratumKeys: [['T', 'd1'], ['T', 'd2'], ['B', 'd1']], nCells: new Int32Array([1000, 4, 600]) }

const sample = {
  cells: [0, 41],
  groups: [['T', 'd1'], ['B', 'd1']],
  genes: ['PTPRC', 'COL1A2'],
  values: [[1.5, 0], [0, 0.25]],
}
const open = (d: AdminDataset, c: typeof counts | null = counts, loadSample?: () => Promise<typeof sample>) => {
  render(<StrataHelp dataset={d} counts={c} loadSample={loadSample} />)
  fireEvent.click(screen.getByRole('button', { name: 'How strata tables work' }))
}
const toDataset = () => fireEvent.click(screen.getByRole('tab', { name: 'This dataset' }))
const panel = () => within(screen.getByRole('tabpanel'))

describe('StrataHelp', () => {
  it('is closed until the info button is clicked', () => {
    render(<StrataHelp dataset={ds(strata)} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens on the simple example, answered from the strata table', () => {
    open(ds(strata))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText(/260 ÷ 3 = 86\.7/)).toBeTruthy()
    expect(screen.getByText(/by the window/)).toBeTruthy()
  })

  it('answers each question once, with the raw-data and strata-table answers side by side', () => {
    open(ds(strata))
    const row = (q: RegExp) => within(panel().getByTestId('help-answers')).getByText(q).closest('tr')!
    const girls = within(row(/What is the girls’ average score\?/))
    expect(girls.getByText(/\(90 \+ 70 \+ 100\) ÷ 3 = 86\.7/)).toBeTruthy()
    expect(girls.getByText(/260 ÷ 3 = 86\.7/)).toBeTruthy()
    expect(girls.getByText('Rows read: 6 rows')).toBeTruthy()
    expect(girls.getByText('Rows read: 4 rows')).toBeTruthy()
    expect(panel().getByText(/Here it’s 6 rows vs 4\. The saving grows with the data: this dataset is 373,000 cells vs 3 rows/)).toBeTruthy()
    expect(panel().getByText(/\(90 \+ 60 \+ 100\) ÷ 3 = 83\.3/)).toBeTruthy()
    expect(within(panel().getByTestId('help-cant')).getByText(/by the window/)).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Single-cell example' }))
    const t = within(row(/What is the average CD3E expression in T cells\?/))
    expect(t.getByText(/\(2\.0 \+ 3\.0 \+ 0\) ÷ 3 = 1\.67/)).toBeTruthy()
    expect(t.getByText(/5\.0 ÷ 3 = 1\.67/)).toBeTruthy()
  })

  it('shows the strata table as every combination of the chosen grouping columns', () => {
    open(ds(strata))
    const steps = screen.getByTestId('help-steps')
    expect(within(steps).getByText(/Choose the grouping columns: Gender and Class/)).toBeTruthy()
    expect(within(steps).getByText(/2 genders × 2 classes = 4 combinations, so 4 rows/)).toBeTruthy()
    // The strata table keeps each grouping column as its own column.
    expect(screen.getAllByRole('columnheader', { name: 'Gender' })).toHaveLength(2)
    expect(screen.getAllByRole('columnheader', { name: 'Class' })).toHaveLength(2)
    expect(screen.queryByRole('columnheader', { name: 'Gender · Class' })).toBeNull()
  })

  it('has the CD3E cells example', () => {
    open(ds(strata))
    fireEvent.click(screen.getByRole('tab', { name: 'Single-cell example' }))
    expect(screen.getByText(/5\.0 ÷ 3 = 1\.67/)).toBeTruthy()
    expect(screen.getByText(/1\.5 ÷ 3 = 0\.5/)).toBeTruthy()
  })

  it('walks through how this dataset’s strata table is made, with real numbers', () => {
    open(ds(strata))
    toDataset()
    const steps = within(panel().getByTestId('help-steps'))
    expect(steps.getByText(/Choose the grouping columns: cell_type \(3 values\), donor_id \(4 values\)/)).toBeTruthy()
    expect(steps.getByText(/2 other cell columns were not chosen/)).toBeTruthy()
    expect(steps.getByText(/3 × 4 = 12 possible combinations, but only 3 have cells, so 3 rows/)).toBeTruthy()
    expect(steps.getByText(/each of the 21,000 genes/)).toBeTruthy()
  })

  it('shows the raw data’s size and the strata table’s largest real rows', () => {
    open(ds(strata))
    toDataset()
    expect(panel().getByText('373,000 cells × 21,000 genes')).toBeTruthy()
    const rows = panel().getByTestId('help-dataset-rows')
    expect(within(rows).getByText('1,000')).toBeTruthy()
    expect(within(rows).getAllByRole('row').slice(1).map((r) => r.textContent)).toEqual([
      expect.stringContaining('1,000'),
      expect.stringContaining('600'),
      expect.stringContaining('4'),
    ])
  })

  it('answers a question about the largest group both ways, and names columns strata can’t group by', () => {
    open(ds(strata))
    toDataset()
    const q = within(panel().getByTestId('help-answers')).getByText(/where cell_type is T\?/).closest('tr')!
    expect(within(q).getByText('Check every cell to find the 1,004 that match, then average them')).toBeTruthy()
    expect(within(q).getByText(/Add up the 2 rows, or 1 row in the cell_type shortcut table/)).toBeTruthy()
    expect(within(q).getByText('Rows read: 373,000 cells')).toBeTruthy()
    expect(within(q).getByText('Rows read: 3 rows (3 with the cell_type shortcut table), about 120,000× fewer')).toBeTruthy()
    const m = within(panel().getByTestId('help-answers')).getByText('Which genes mark that group?').closest('tr')!
    expect(within(m).getByText('Rows read: 373,000 cells × 21,000 genes')).toBeTruthy()
    expect(within(m).getByText('Rows read: 3 rows × 21,000 genes, the same 120,000× fewer')).toBeTruthy()
    expect(within(panel().getByTestId('help-cant')).getByText(/Phase/)).toBeTruthy()
  })

  it('shows 10 sample cells only when asked, and keeps them while the window is open', async () => {
    const loadSample = vi.fn(async () => sample)
    open(ds(strata), counts, loadSample)
    toDataset()
    expect(loadSample).not.toHaveBeenCalled()
    fireEvent.click(panel().getByRole('button', { name: 'Show 10 sample cells' }))
    const table = await waitFor(() => panel().getByTestId('help-raw-sample'))
    expect(within(table).getByRole('columnheader', { name: 'PTPRC' })).toBeTruthy()
    expect(within(table).getByText('#42')).toBeTruthy()
    expect(within(table).getByText('1.50')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Simple example' }))
    toDataset()
    expect(panel().getByTestId('help-raw-sample')).toBeTruthy()
    expect(loadSample).toHaveBeenCalledTimes(1)
  })

  it('reports a failed sample read and lets you try again', async () => {
    const loadSample = vi.fn().mockRejectedValueOnce(new Error('403 Forbidden')).mockResolvedValueOnce(sample)
    open(ds(strata), counts, loadSample)
    toDataset()
    fireEvent.click(panel().getByRole('button', { name: 'Show 10 sample cells' }))
    await waitFor(() => expect(panel().getByText(/403 Forbidden/)).toBeTruthy())
    fireEvent.click(panel().getByRole('button', { name: 'Show 10 sample cells' }))
    await waitFor(() => expect(panel().getByTestId('help-raw-sample')).toBeTruthy())
  })

  it('waits for the grouping table before showing real rows and answers', () => {
    open(ds(strata), null)
    toDataset()
    expect(panel().getAllByText(/Loading the grouping table/).length).toBeGreaterThan(0)
    expect(panel().getByTestId('help-steps')).toBeTruthy()
  })

  it('says when the grouping table could not be loaded instead of loading forever', () => {
    render(<StrataHelp dataset={ds(strata)} counts={null} countsError="403 Forbidden" />)
    fireEvent.click(screen.getByRole('button', { name: 'How strata tables work' }))
    toDataset()
    expect(panel().getAllByText(/Could not load the grouping table: 403 Forbidden/).length).toBeGreaterThan(0)
    expect(panel().queryByText(/Loading the grouping table/)).toBeNull()
  })

  it('notes that chat skips strata when there are no shortcut tables', () => {
    open(ds({ ...strata, coarse: [] }))
    toDataset()
    expect(panel().getByText(/has no shortcut tables, so chat doesn’t use its strata/)).toBeTruthy()
  })

  it('says roughly how much the sample will read', () => {
    open(ds(strata), counts, async () => sample)
    toDataset()
    expect(panel().getByText(/Reads the grouping columns and 3 genes for every cell \(about 5 MB\)/)).toBeTruthy()
  })

  it('says when this dataset has no grouping table', () => {
    open(ds({ schema_version: null, atomic: null, coarse: [] }))
    fireEvent.click(screen.getByRole('tab', { name: 'This dataset' }))
    expect(screen.getByText(/has no strata tables/)).toBeTruthy()
  })
})
