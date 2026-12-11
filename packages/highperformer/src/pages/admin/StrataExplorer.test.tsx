import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import StrataExplorer from './tabs/StrataExplorer'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const axes = ['cell_type', 'donor']
const counts = {
  stratumKeys: [['T', 'd1'], ['T', 'd2'], ['B', 'd1']],
  nCells: new Int32Array([100, 4, 60]),
}

const rows = () => within(screen.getByTestId('strata-explorer')).getAllByRole('row').slice(1)
const rowText = (label: string) => within(screen.getByTestId('strata-explorer')).getByText(label).closest('tr')!

describe('StrataExplorer (Groups)', () => {
  it('groups by the first grouping column by default: one flat row per value, biggest first', () => {
    render(<StrataExplorer axes={axes} counts={counts} />)
    expect(rows().map((r) => r.textContent)).toEqual([expect.stringContaining('T'), expect.stringContaining('B')])
    const t = within(rowText('T'))
    expect(t.getByText('104')).toBeTruthy()
    // How finely the grouping table splits T doesn't make T's own numbers unreliable: no warning.
    expect(t.queryByText(/⚠/)).toBeNull()
    expect(screen.queryByRole('columnheader', { name: /Grouping-table rows|Small groups/ })).toBeNull()
    // Flat: nothing to expand.
    expect(screen.queryByRole('button', { name: /expand/i })).toBeNull()
    expect(screen.getByRole('columnheader', { name: 'cell_type' })).toBeTruthy()
  })

  it('groups by another column, or a combination, when told to', () => {
    render(<StrataExplorer axes={axes} counts={counts} columns={['donor']} />)
    expect(rows()[0].textContent).toContain('d1')
    expect(within(rowText('d1')).getByText('160')).toBeTruthy()
    cleanup()
    render(<StrataExplorer axes={axes} counts={counts} columns={['cell_type', 'donor']} />)
    expect(rows()).toHaveLength(3)
    expect(screen.getByRole('columnheader', { name: 'donor' })).toBeTruthy()
    // T·d2 has 4 cells: the group itself is too small.
    expect(within(rows()[2]).getByText('⚠ too few cells for reliable averages')).toBeTruthy()
    expect(within(rows()[0]).queryByText(/⚠/)).toBeNull()
  })

  it('has a Group by picker', () => {
    render(<StrataExplorer axes={axes} counts={counts} />)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Group by' }))
    fireEvent.click(screen.getByTitle('donor'))
    expect(screen.getByRole('columnheader', { name: 'donor' })).toBeTruthy()
  })

  it('adds a looked-up gene’s mean and % above 0 to every row, matching rows by label', () => {
    const gene = {
      label: 'MYCN',
      stratumKeys: [['B', 'd1'], ['T', 'd1'], ['T', 'd2']],
      sumX: new Float32Array([60, 200, 0]),
      nnz: new Int32Array([30, 80, 0]),
    }
    render(<StrataExplorer axes={axes} counts={counts} gene={gene} />)
    expect(screen.getByRole('columnheader', { name: 'MYCN mean' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: /^% above 0/ })).toBeTruthy()
    const t = within(rowText('T'))
    expect(t.getByText('1.92')).toBeTruthy()
    expect(t.getByText('77%')).toBeTruthy()
    expect(within(rowText('B')).getByText('50%')).toBeTruthy()
  })

  it('sorts number-like values as numbers', () => {
    const keys = [['2'], ['10'], ['9']]
    render(<StrataExplorer axes={['cluster']} counts={{ stratumKeys: keys, nCells: new Int32Array([5, 30, 20]) }} />)
    fireEvent.click(screen.getByRole('columnheader', { name: /cluster/ }))
    expect(rows().map((r) => r.querySelector('td')?.textContent)).toEqual(['2', '9', '10'])
  })

  it('shows every chosen column in the Group by box', () => {
    render(<StrataExplorer axes={axes} counts={counts} columns={['cell_type', 'donor']} />)
    const box = screen.getByRole('combobox', { name: 'Group by' }).closest('.ant-select')!
    expect(within(box as HTMLElement).getByText('cell_type')).toBeTruthy()
    expect(within(box as HTMLElement).getByText('donor')).toBeTruthy()
  })

  it('explains what % above 0 means on log-normalised and on scaled data', async () => {
    const gene = { label: 'MYCN', stratumKeys: [['T', 'd1']], sumX: new Float32Array([1]), nnz: new Int32Array([1]) }
    render(<StrataExplorer axes={axes} counts={counts} gene={gene} />)
    fireEvent.mouseEnter(screen.getByLabelText('What % above 0 means'))
    expect(await screen.findByText(/share of cells expressing the gene.*0 is the dataset average/)).toBeTruthy()
  })

  it('shows — and says so when gene rows can’t be matched to the grouping table', () => {
    // The gene has no row for T·d2 (e.g. a label written differently).
    const gene = {
      label: 'MYCN',
      stratumKeys: [['B', 'd1'], ['T', 'd1']],
      sumX: new Float32Array([60, 200]),
      nnz: new Int32Array([30, 80]),
    }
    render(<StrataExplorer axes={axes} counts={counts} gene={gene} />)
    expect(within(rowText('B')).getByText('1.00')).toBeTruthy()
    expect(within(rowText('T')).getAllByText('—')).toHaveLength(2)
    expect(screen.getByText(/1 grouping-table row couldn’t be matched to MYCN’s values\. Groups containing them show —\./)).toBeTruthy()
  })

  it('does not double-count when two grouping-table rows share a label', () => {
    const dup = { stratumKeys: [['T', 'd1'], ['T', 'd1'], ['B', 'd1']], nCells: new Int32Array([100, 4, 60]) }
    const gene = { label: 'MYCN', stratumKeys: [['T', 'd1'], ['B', 'd1']], sumX: new Float32Array([200, 60]), nnz: new Int32Array([80, 30]) }
    render(<StrataExplorer axes={axes} counts={dup} gene={gene} />)
    expect(within(rowText('T')).getAllByText('—')).toHaveLength(2)
    expect(within(rowText('B')).getByText('50%')).toBeTruthy()
    expect(screen.getByText(/2 grouping-table rows share a label with another row/)).toBeTruthy()
  })

  it('shows loading until counts arrive', () => {
    render(<StrataExplorer axes={axes} counts={null} />)
    expect(screen.getByTestId('strata-explorer').querySelector('.ant-spin')).toBeTruthy()
  })
})
