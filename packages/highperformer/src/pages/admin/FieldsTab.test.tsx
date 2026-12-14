import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import FieldsTab from './tabs/FieldsTab'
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
  { key: 'cell_type', label: 'Cell type', order: 2, canonical: 'cell_type', suggested: ['author_cell_type'] },
  { key: 'assay', label: 'Assay', order: 4, canonical: 'assay', suggested: [] },
  { key: 'tissue', label: 'Tissue', order: 1, canonical: 'tissue', suggested: ['organ'] },
  { key: 'disease', label: 'Disease', order: 3, canonical: 'disease', suggested: [] },
]

const col = (
  name: string,
  dtype: ObsColumn['dtype'],
  values: string[] | null = null,
  facet: string | null = null,
): ObsColumn => ({ name, dtype, values, cardinality: values?.length ?? null, facet })

function ds(obs_columns: ObsColumn[] | null, facet_columns: Record<string, string | null> = {}): AdminDataset {
  return {
    id: 'alpha',
    slug: 'alpha',
    name: 'Alpha',
    facet_columns,
    metadata: obs_columns == null ? null : { obs_columns },
  } as unknown as AdminDataset
}

function renderTab(dataset: AdminDataset) {
  const value = { status: 'ready', replaceDataset: () => {}, reload: async () => {}, filters: [], saving: new Set<string>(), setSaving: () => {}, datasets: [dataset], collections: [], datasources: [], facets } as AdminData
  render(
    <MemoryRouter>
      <AdminDataContext.Provider value={value}>
        <FieldsTab dataset={dataset} />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

const filterRow = (label: string) => screen.getByTestId(`filter-${label}`)

// Tissue auto, Cell type set to author_cell_type, Disease blocked, Assay missing.
const sample = [
  col('n_counts', 'numeric'),
  col('tissue', 'categorical', ['lung'], 'tissue'),
  col('Tissue', 'categorical', ['Lung']),
  col('cell_type', 'categorical', ['a', 'b']),
  col('author_cell_type', 'categorical', ['AE1'], 'cell_type'),
  col('ALK_Status', 'categorical', ['MUTATED', 'WT']),
]
const sampleMapping = { cell_type: 'author_cell_type', disease: null }

describe('FieldsTab', () => {
  it('lists the four filters in order, each with a picker', () => {
    renderTab(ds(sample, sampleMapping))
    const labels = screen.getAllByTestId(/^filter-/).map((el) => el.dataset.testid)
    expect(labels).toEqual(['filter-Tissue', 'filter-Cell type', 'filter-Disease', 'filter-Assay'])
    for (const label of ['Tissue', 'Cell type', 'Disease', 'Assay']) {
      expect(within(filterRow(label)).getByLabelText(`${label} column`)).toBeTruthy()
    }
    expect(screen.getByText('Which column feeds each filter. Changes save immediately.')).toBeTruthy()
  })

  it('shows the values of the column feeding an auto or set filter', () => {
    renderTab(ds(sample, sampleMapping))
    expect(within(filterRow('Tissue')).getByText('tissue', { selector: 'code' })).toBeTruthy()
    expect(within(filterRow('Tissue')).getByText('lung')).toBeTruthy()
    expect(within(filterRow('Cell type')).getByText('author_cell_type', { selector: 'code' })).toBeTruthy()
    expect(within(filterRow('Cell type')).getByText('AE1')).toBeTruthy()
  })

  it('omits a turned-off filter and says its column is in use', () => {
    const enabled = facets.filter((f) => f.key !== 'disease')
    const value = { status: 'ready', replaceDataset: () => {}, reload: async () => {}, saving: new Set<string>(), setSaving: () => {}, datasets: [], collections: [], datasources: [], facets: enabled,
      filters: facets.map((f) => ({ ...f, enabled: f.key !== 'disease' })) } as unknown as AdminData
    const dataset = ds([col('disease', 'categorical', ['x']), col('tissue', 'categorical', ['lung'], 'tissue')], { disease: 'disease' })
    render(
      <MemoryRouter>
        <AdminDataContext.Provider value={value}>
          <FieldsTab dataset={dataset} />
        </AdminDataContext.Provider>
      </MemoryRouter>,
    )
    expect(screen.queryByTestId('filter-Disease')).toBeNull()
    expect(screen.getAllByTestId(/^filter-/)).toHaveLength(3)
  })

  it('says when a filter is blocked', () => {
    renderTab(ds(sample, sampleMapping))
    expect(within(filterRow('Disease')).getByText('Blocked: this dataset has no Disease filter.')).toBeTruthy()
  })

  it('says when no column has the canonical name', () => {
    renderTab(ds(sample, sampleMapping))
    expect(filterRow('Assay').textContent).toContain('Choose a column.')
    expect(filterRow('Assay').textContent).not.toContain('No column named')
  })

  it('says why an ineligible canonical column cannot feed the filter', () => {
    renderTab(ds([col('assay', 'string', null)]))
    expect(filterRow('Assay').textContent).toContain(
      'Choose a column. assay has no recorded values (over 100 categories or not categorical).',
    )
  })

  it('says when the canonical column is used by another filter', () => {
    renderTab(ds([col('assay', 'categorical', ['x'], 'tissue')]))
    expect(filterRow('Assay').textContent).toContain('Choose a column. assay is used by Tissue.')
  })

  it('says when the set column is missing', () => {
    renderTab(ds(sample, { assay: 'gone' }))
    expect(filterRow('Assay').textContent).toContain(
      'Set to gone, which is missing or has no recorded values in the latest harvest.',
    )
  })

  it('no longer lists near misses under a filter', () => {
    renderTab(ds(sample, sampleMapping))
    expect(within(filterRow('Tissue')).queryByText('Tissue', { selector: 'code' })).toBeNull()
    expect(screen.queryByText(/also matches|not matched/)).toBeNull()
  })

  it('lists other columns, categorical by default', () => {
    renderTab(ds(sample, sampleMapping))
    const other = screen.getByTestId('other-columns')
    expect(within(other).getByText('ALK_Status')).toBeTruthy()
    expect(within(other).getByText('cell_type')).toBeTruthy()
    expect(within(other).queryByText('n_counts')).toBeNull()
    expect(within(other).queryByText('Tissue')).toBeNull()
    fireEvent.click(screen.getByLabelText('Categorical only'))
    expect(within(other).getByText('n_counts')).toBeTruthy()
  })

  it('searches other columns', () => {
    renderTab(ds([...sample, col('leiden', 'categorical', ['0'])], sampleMapping))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lei' } })
    const other = screen.getByTestId('other-columns')
    expect(within(other).getByText('leiden')).toBeTruthy()
    expect(within(other).queryByText('ALK_Status')).toBeNull()
  })

  it('shows 20 chips and a show-all toggle for long value lists', () => {
    const values = Array.from({ length: 30 }, (_, i) => `v${i}`)
    renderTab(ds([col('cell_type', 'categorical', values, 'cell_type')]))
    expect(screen.getAllByText(/^v\d+$/)).toHaveLength(20)
    fireEvent.click(screen.getByText('show all (30)'))
    expect(screen.getAllByText(/^v\d+$/)).toHaveLength(30)
  })

  it('says not harvested when the first harvest failed', () => {
    const failed = {
      id: 'alpha', slug: 'alpha', name: 'Alpha', facet_columns: {},
      metadata: { status: 'error', fetched_at: null, obs_columns: [] },
    } as unknown as AdminDataset
    renderTab(failed)
    expect(screen.getByText('Not harvested yet')).toBeTruthy()
  })

  it('says when metadata is missing', () => {
    renderTab(ds(null))
    expect(screen.getByText('Not harvested yet')).toBeTruthy()
  })
})
