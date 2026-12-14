import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import AdminFields from './AdminFields'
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
  { key: 'tissue', label: 'Tissue', order: 10, canonical: 'tissue', suggested: ['organ'] },
  { key: 'cell_type', label: 'Cell type', order: 20, canonical: 'cell_type', suggested: ['author_cell_type'] },
  { key: 'disease', label: 'Disease', order: 30, canonical: 'disease', suggested: [] },
]

const col = (name: string, facet: string | null = null, dtype: ObsColumn['dtype'] = 'categorical', values: string[] = ['x']): ObsColumn => ({
  name, dtype, values: dtype === 'categorical' ? values : null, facet,
})

function dataset(
  slug: string,
  name: string,
  collection_id: string | null,
  columns: ObsColumn[] | null,
  facet_columns: Record<string, string | null> = {},
): AdminDataset {
  return {
    id: slug, slug, name, collection_id, is_public: true, required_roles: [], facet_columns,
    metadata: columns == null ? null : { obs_columns: columns, status: 'ok', n_obs: 10 },
  } as unknown as AdminDataset
}

// alpha: Tissue auto, Cell type set, Disease blocked.
// beta: Tissue auto, Cell type missing (suggestion author_cell_type), Disease broken.
// gamma: everything auto.
const datasets = [
  dataset(
    'alpha', 'Alpha', 'c1',
    [col('tissue', 'tissue', 'categorical', ['liver', 'lung']), col('author_cell_type', 'cell_type', 'categorical', ['AE1', 'AE2']), col('leiden')],
    { cell_type: 'author_cell_type', disease: null },
  ),
  dataset('beta', 'Beta', 'c1', [col('tissue', 'tissue'), col('author_cell_type'), col('total_counts', null, 'numeric')], { disease: 'gone' }),
  dataset('gamma', 'Gamma', null, [col('tissue', 'tissue'), col('cell_type', 'cell_type'), col('disease', 'disease')]),
  dataset('never', 'Never', null, null),
]

function renderPage(url = '/admin/fields?tab=mapping') {
  const value = {
    status: 'ready',
    datasets,
    collections: [{ id: 'c1', name: 'Coll One' }],
    datasources: [],
    facets,
    replaceDataset: () => {},
    reload: async () => {},
    filters: [],
    fields: [],
    saving: new Set<string>(),
    setSaving: () => {},
  } as unknown as AdminData
  render(
    <MemoryRouter initialEntries={[url]}>
      <AdminDataContext.Provider value={value}>
        <AdminFields />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

const rowOf = (text: string) => screen.getByText(text).closest('tr')!

describe('AdminFields tabs', () => {
  afterEach(cleanup)

  it('opens on Fields, with the field list, ahead of Filters, Mapping and Columns', () => {
    renderPage('/admin/fields')
    expect(screen.getByRole('heading', { name: 'Fields' })).toBeTruthy()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Fields', 'Filters', 'Mapping', 'Columns'])
    expect(screen.getByRole('tab', { name: 'Fields', selected: true })).toBeTruthy()
    expect(screen.getByText('All fields')).toBeTruthy()
  })

  it('still opens the Filters tab from ?tab=filters', () => {
    renderPage('/admin/fields?tab=filters')
    expect(screen.getByRole('tab', { name: 'Filters', selected: true })).toBeTruthy()
    expect(screen.getByText('Main filters')).toBeTruthy()
  })

  it('falls back to Fields for an unknown tab', () => {
    renderPage('/admin/fields?tab=nope')
    expect(screen.getByRole('tab', { name: 'Fields', selected: true })).toBeTruthy()
  })
})

describe('AdminFields mapping', () => {
  it('has no column for a filter that is turned off', () => {
    renderPage()
    expect(screen.queryByRole('columnheader', { name: /^Assay/ })).toBeNull()
  })

  it('heads each filter with its coverage', () => {
    renderPage()
    const header = (label: string) => screen.getByRole('columnheader', { name: new RegExp(`^${label}`) })
    expect(within(header('Tissue')).getByText('3 of 3')).toBeTruthy()
    expect(within(header('Cell type')).getByText('2 of 3 · 1 set')).toBeTruthy()
    expect(within(header('Disease')).getByText('1 of 3 · 1 blocked · 1 broken')).toBeTruthy()
  })

  it('shows the column feeding each filter, grouped by collection', () => {
    renderPage()
    expect(screen.getByText('Coll One')).toBeTruthy()
    expect(within(rowOf('Alpha')).getByText('tissue')).toBeTruthy()
    expect(within(rowOf('Gamma')).getByText('cell_type')).toBeTruthy()
  })

  it('marks a set column', () => {
    renderPage()
    const row = rowOf('Alpha')
    expect(within(row).getByText('author_cell_type')).toBeTruthy()
    expect(within(row).getByText('set')).toBeTruthy()
  })

  it('marks a blocked filter', () => {
    renderPage()
    expect(within(rowOf('Alpha')).getByText('blocked')).toBeTruthy()
  })

  it('marks a missing filter with its suggestion', () => {
    renderPage()
    const row = rowOf('Beta')
    expect(within(row).getByLabelText('No column for Cell type')).toBeTruthy()
    expect(within(row).getByText('💡author_cell_type')).toBeTruthy()
  })

  it('marks a broken mapping', () => {
    renderPage()
    const row = rowOf('Beta')
    expect(within(row).getByText('gone')).toBeTruthy()
    expect(within(row).getByText('✕')).toBeTruthy()
  })

  it('says when columns are unknown', () => {
    renderPage()
    expect(within(rowOf('Never')).getByText('not harvested')).toBeTruthy()
  })

  it('opens the picker, values and dataset link from a cell', async () => {
    renderPage()
    fireEvent.click(within(rowOf('Alpha')).getByText('author_cell_type'))
    expect(await screen.findByLabelText('Cell type column')).toBeTruthy()
    expect(screen.getByText('AE1')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open dataset →' }).getAttribute('href')).toBe('/admin/datasets/alpha?tab=fields')
  })

  it('narrows to datasets that need attention', () => {
    renderPage()
    fireEvent.click(screen.getByLabelText('Only needs attention'))
    expect(screen.getByText('Beta')).toBeTruthy()
    expect(screen.queryByText('Alpha')).toBeNull()
    expect(screen.queryByText('Gamma')).toBeNull()
    expect(screen.queryByText('Never')).toBeNull()
  })

  it('searches datasets', () => {
    renderPage()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'gam' } })
    expect(screen.getByText('Gamma')).toBeTruthy()
    expect(screen.queryByText('Alpha')).toBeNull()
  })

  it('links datasets to their fields tab', () => {
    renderPage()
    expect(screen.getByText('Alpha').closest('a')!.getAttribute('href')).toBe('/admin/datasets/alpha?tab=fields')
  })
})

describe('AdminFields columns', () => {
  it('lists suggested columns with the filter they could feed', () => {
    renderPage('/admin/fields?tab=columns')
    expect(screen.getByText('Suggested columns')).toBeTruthy()
    expect(screen.queryByText(/case or separators/)).toBeNull()
    const row = rowOf('author_cell_type')
    expect(within(row).getByText('Cell type')).toBeTruthy()
    expect(within(row).getByText('1')).toBeTruthy()
  })

  it('lists unused categorical columns, numeric ones on request', () => {
    renderPage('/admin/fields?tab=columns')
    expect(screen.getByText('leiden')).toBeTruthy()
    expect(screen.queryByText('total_counts')).toBeNull()
    fireEvent.click(screen.getByLabelText('Categorical only'))
    expect(screen.getByText('total_counts')).toBeTruthy()
  })

  it('expands an unused column to dataset links', () => {
    renderPage('/admin/fields?tab=columns')
    fireEvent.click(screen.getByText('leiden'))
    expect(screen.getByRole('link', { name: 'Alpha' }).getAttribute('href')).toBe('/admin/datasets/alpha?tab=fields')
  })
})
