import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import TagsTab from './tabs/TagsTab'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, FacetDefinition, ObsColumn } from './types'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})

afterEach(cleanup)

const facets: FacetDefinition[] = [
  { key: 'cell_type', label: 'Cell type', order: 2, columns: ['cell_type', 'author_cell_type'] },
  { key: 'tissue', label: 'Tissue', order: 1, columns: ['tissue'] },
  { key: 'donor', label: 'Donor', order: 3, columns: ['donor_id', 'patient'] },
]

const col = (name: string, dtype: ObsColumn['dtype'], values: string[] | null = null): ObsColumn => ({
  name, dtype, values, cardinality: values?.length ?? null,
})

function ds(obs_columns: ObsColumn[] | null): AdminDataset {
  return {
    slug: 'alpha',
    name: 'Alpha',
    metadata: obs_columns == null ? null : { obs_columns },
  } as unknown as AdminDataset
}

function renderTab(dataset: AdminDataset) {
  const value = { status: 'ready', replaceDataset: () => {}, datasets: [dataset], collections: [], datasources: [], facets } as AdminData
  render(
    <MemoryRouter>
      <AdminDataContext.Provider value={value}>
        <TagsTab dataset={dataset} />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

const filterRow = (label: string) => screen.getByTestId(`filter-${label}`)

const sample = [
  col('n_counts', 'numeric'),
  col('cell_type', 'categorical', ['a', 'b']),
  col('author_cell_type', 'categorical', ['AE1']),
  col('tissue', 'categorical', ['lung']),
  col('Tissue', 'categorical', ['Lung']),
  col('ALK_Status', 'categorical', ['MUTATED', 'WT']),
]

describe('TagsTab', () => {
  it('lists filters in order with the column feeding each and its values', () => {
    renderTab(ds(sample))
    const labels = screen.getAllByTestId(/^filter-/).map((el) => el.dataset.testid)
    expect(labels).toEqual(['filter-Tissue', 'filter-Cell type', 'filter-Donor'])
    expect(within(filterRow('Tissue')).getByText('tissue')).toBeTruthy()
    expect(within(filterRow('Tissue')).getByText('lung')).toBeTruthy()
  })

  it('names a second matching column and its values', () => {
    renderTab(ds(sample))
    const row = filterRow('Cell type')
    expect(within(row).getByText('also matches')).toBeTruthy()
    expect(within(row).getByText('author_cell_type')).toBeTruthy()
    expect(within(row).getByText('AE1')).toBeTruthy()
  })

  it('points out a near-miss column under its filter', () => {
    renderTab(ds(sample))
    const row = filterRow('Tissue')
    expect(within(row).getByText('Tissue', { selector: 'code' })).toBeTruthy()
    expect(within(row).getByText(/not matched/)).toBeTruthy()
  })

  it('says when nothing feeds a filter', () => {
    renderTab(ds(sample))
    expect(within(filterRow('Donor')).getByText(/Nothing feeds this/)).toBeTruthy()
  })

  it('lists other columns, categorical by default', () => {
    renderTab(ds(sample))
    const other = screen.getByTestId('other-columns')
    expect(within(other).getByText('ALK_Status')).toBeTruthy()
    expect(within(other).queryByText('n_counts')).toBeNull()
    expect(within(other).queryByText('Tissue')).toBeNull()
    fireEvent.click(screen.getByLabelText('Categorical only'))
    expect(within(other).getByText('n_counts')).toBeTruthy()
  })

  it('searches other columns', () => {
    renderTab(ds([...sample, col('leiden', 'categorical', ['0'])]))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lei' } })
    const other = screen.getByTestId('other-columns')
    expect(within(other).getByText('leiden')).toBeTruthy()
    expect(within(other).queryByText('ALK_Status')).toBeNull()
  })

  it('shows 20 chips and a show-all toggle for long value lists', () => {
    const values = Array.from({ length: 30 }, (_, i) => `v${i}`)
    renderTab(ds([col('cell_type', 'categorical', values)]))
    expect(screen.getAllByText(/^v\d+$/)).toHaveLength(20)
    fireEvent.click(screen.getByText('show all (30)'))
    expect(screen.getAllByText(/^v\d+$/)).toHaveLength(30)
  })

  it('says when metadata is missing', () => {
    renderTab(ds(null))
    expect(screen.getByText('Not harvested yet')).toBeTruthy()
  })
})
