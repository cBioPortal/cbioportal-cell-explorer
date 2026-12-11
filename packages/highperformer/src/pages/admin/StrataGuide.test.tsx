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
  it('summarises how the cells were grouped', () => {
    render(<StrataGuide dataset={ds(strata)} />)
    const summary = screen.getByTestId('strata-summary')
    expect(within(summary).getByText(/Cells are grouped by/)).toBeTruthy()
    expect(within(summary).getByText('cell_type · donor_id')).toBeTruthy()
    expect(within(summary).getByText(/331 groups/)).toBeTruthy()
    expect(within(summary).getByText('cell_type (11)')).toBeTruthy()
  })

  it('has a collapsed explainer', () => {
    render(<StrataGuide dataset={ds(strata)} />)
    fireEvent.click(screen.getByText('What is a strata table?'))
    expect(screen.getByText(/pre-computed summary/)).toBeTruthy()
  })

  it('lists which questions are fast, including the ones strata never answer', () => {
    render(<StrataGuide dataset={ds(strata)} />)
    const list = screen.getByTestId('strata-speeds')
    expect(within(list).getByText('cell_type')).toBeTruthy()
    expect(within(list).getAllByText('instant')).toHaveLength(1)
    expect(within(list).getAllByText('fast')).toHaveLength(1)
    expect(within(list).getByText(/Lasso or other hand-picked cell selections/)).toBeTruthy()
  })

  it('collapses slow columns into one line that can be expanded', () => {
    render(<StrataGuide dataset={ds(strata)} />)
    const list = screen.getByTestId('strata-speeds')
    expect(within(list).queryByText('Phase')).toBeNull()
    expect(within(list).getByText('1 other column scans raw data')).toBeTruthy()
    fireEvent.click(within(list).getByRole('button', { name: 'Show' }))
    expect(within(list).getByText('Phase')).toBeTruthy()
    fireEvent.click(within(list).getByRole('button', { name: 'Hide' }))
    expect(within(list).queryByText('Phase')).toBeNull()
  })

  it('says when there are no strata tables and marks every column slow', () => {
    render(<StrataGuide dataset={ds({ schema_version: null, atomic: null, coarse: [] })} />)
    expect(screen.getByText(/No strata tables\. Grouped questions about this dataset scan the raw data\./)).toBeTruthy()
    const list = screen.getByTestId('strata-speeds')
    expect(within(list).queryByText('instant')).toBeNull()
    expect(within(list).getByText('3 columns scan raw data')).toBeTruthy()
  })

  it('renders nothing when the strata state is unknown', () => {
    const { container } = render(<StrataGuide dataset={ds(null)} />)
    expect(container.textContent).toBe('')
  })
})
