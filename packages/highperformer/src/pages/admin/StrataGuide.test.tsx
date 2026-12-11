import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import StrataGuide from './tabs/StrataGuide'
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

const cat = (name: string) => ({ name, dtype: 'categorical' })
function ds(strata: unknown, columns: object[] = [cat('cell_type'), cat('donor_id'), cat('Phase')]): AdminDataset {
  return { metadata: { obs_columns: columns, strata } } as unknown as AdminDataset
}
const strata = {
  schema_version: '1',
  atomic: { axes: ['cell_type', 'donor_id'], n_strata: 331 },
  coarse: [{ slug: 'cell_type', axes: ['cell_type'], n_strata: 11 }],
}

describe('StrataGuide', () => {
  it('summarises how the cells were grouped as a diagram', () => {
    render(<StrataGuide dataset={ds(strata)} />)
    const summary = within(screen.getByTestId('strata-summary'))
    expect(summary.getByText('cell_type · donor_id')).toBeTruthy()
    expect(summary.getByText('331 rows')).toBeTruthy()
    // Nothing to select here, so a labelled box rather than a button.
    expect(summary.getByLabelText('Shortcut table cell_type, 11 rows')).toBeTruthy()
  })

  it('spells out what the strata tables are under the section title', () => {
    render(<StrataGuide dataset={ds(strata)} />)
    expect(screen.getByText('1 grouping table + 1 shortcut table')).toBeTruthy()
    cleanup()
    render(<StrataGuide dataset={ds({ ...strata, coarse: [] })} />)
    expect(screen.getByText('1 grouping table, no shortcut tables')).toBeTruthy()
  })

  it('offers the how-it-works window from the summary title', () => {
    render(<StrataGuide dataset={ds(strata)} />)
    expect(screen.getByRole('button', { name: 'How strata tables work' })).toBeTruthy()
    expect(screen.queryByText('What is a strata table?')).toBeNull()
  })

  it('lists which questions are fast, including the ones strata never answer', () => {
    render(<StrataGuide dataset={ds(strata)} />)
    const list = screen.getByTestId('strata-speeds')
    expect(within(list).getByText('cell_type')).toBeTruthy()
    expect(within(list).getAllByText('Instant')).toHaveLength(1)
    expect(within(list).getAllByText('Fast')).toHaveLength(1)
    expect(within(list).getByText(/Custom cell selections/)).toBeTruthy()
  })

  it('collapses slow columns into one line that can be expanded', () => {
    render(<StrataGuide dataset={ds(strata)} />)
    const list = screen.getByTestId('strata-speeds')
    expect(within(list).queryByText('Phase')).toBeNull()
    expect(within(list).getByText('1 additional column reads the raw data')).toBeTruthy()
    fireEvent.click(within(list).getByRole('button', { name: 'Show' }))
    expect(within(list).getByText('Phase')).toBeTruthy()
    fireEvent.click(within(list).getByRole('button', { name: 'Hide' }))
    expect(within(list).queryByText('Phase')).toBeNull()
  })

  it('says when there are no strata tables and marks every column slow', () => {
    render(<StrataGuide dataset={ds({ schema_version: null, atomic: null, coarse: [] })} />)
    expect(screen.getByText(/No strata tables\. Grouped questions about this dataset scan the raw data\./)).toBeTruthy()
    const list = screen.getByTestId('strata-speeds')
    expect(within(list).queryByText('Instant')).toBeNull()
    expect(within(list).getByText('3 columns read the raw data')).toBeTruthy()
  })

  it('renders nothing when the strata state is unknown', () => {
    const { container } = render(<StrataGuide dataset={ds(null)} />)
    expect(container.textContent).toBe('')
  })
})
