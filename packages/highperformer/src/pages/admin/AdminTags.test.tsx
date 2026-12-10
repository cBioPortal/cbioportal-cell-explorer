import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import AdminTags from './AdminTags'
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
  { key: 'tissue', label: 'Tissue', order: 10, columns: ['tissue', 'organ'] },
  { key: 'cell_type', label: 'Cell type', order: 20, columns: ['cell_type', 'author_cell_type'] },
]

const col = (name: string, dtype: ObsColumn['dtype'] = 'categorical', values: string[] = []): ObsColumn => ({ name, dtype, values })

function dataset(slug: string, name: string, collection_id: string | null, columns: ObsColumn[] | null): AdminDataset {
  return {
    id: slug, slug, name, collection_id, is_public: true, required_roles: [],
    metadata: columns == null ? null : { obs_columns: columns, status: 'ok', n_obs: 10 },
  } as unknown as AdminDataset
}

const datasets = [
  dataset('alpha', 'Alpha', 'c1', [col('organ', 'categorical', ['liver', 'lung']), col('cell_type'), col('author_cell_type'), col('Tissue'), col('leiden')]),
  dataset('beta', 'Beta', 'c1', [col('tissue'), col('total_counts', 'numeric')]),
  dataset('gamma', 'Gamma', null, [col('tissue'), col('cell_type')]),
  dataset('never', 'Never', null, null),
]

function renderPage(url = '/admin/tags') {
  const value = {
    status: 'ready',
    datasets,
    collections: [{ id: 'c1', name: 'Coll One' }],
    datasources: [],
    facets,
  } as unknown as AdminData
  render(
    <MemoryRouter initialEntries={[url]}>
      <AdminDataContext.Provider value={value}>
        <AdminTags />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

const rowOf = (text: string) => screen.getByText(text).closest('tr')!

describe('AdminTags mapping', () => {
  it('heads each filter with its coverage', () => {
    renderPage()
    const tissue = screen.getByRole('columnheader', { name: /^Tissue/ })
    expect(within(tissue).getByText('3 of 3')).toBeTruthy()
    const cellType = screen.getByRole('columnheader', { name: /^Cell type/ })
    expect(within(cellType).getByText('2 of 3 · 1 ⚠')).toBeTruthy()
  })

  it('shows the column feeding each filter, grouped by collection', () => {
    renderPage()
    expect(screen.getByText('Coll One')).toBeTruthy()
    expect(within(rowOf('Alpha')).getByText('organ')).toBeTruthy()
    expect(within(rowOf('Gamma')).getByText('cell_type')).toBeTruthy()
  })

  it('flags a second matching column', () => {
    renderPage()
    expect(within(rowOf('Alpha')).getByLabelText('Also matches: author_cell_type')).toBeTruthy()
  })

  it('marks a filter with no column', () => {
    renderPage()
    expect(within(rowOf('Beta')).getByLabelText('No column for Cell type')).toBeTruthy()
  })

  it('says when columns are unknown', () => {
    renderPage()
    expect(within(rowOf('Never')).getByText('not harvested')).toBeTruthy()
  })

  it('shows a column’s values from its cell', async () => {
    renderPage()
    fireEvent.click(within(rowOf('Alpha')).getByText('organ'))
    expect(await screen.findByText('liver')).toBeTruthy()
    expect(screen.getByText('lung')).toBeTruthy()
  })

  it('narrows to gaps and conflicts', () => {
    renderPage()
    fireEvent.click(screen.getByLabelText('Only gaps and conflicts'))
    expect(screen.getByText('Alpha')).toBeTruthy()
    expect(screen.getByText('Beta')).toBeTruthy()
    expect(screen.queryByText('Gamma')).toBeNull()
    expect(screen.queryByText('Never')).toBeNull()
  })

  it('searches datasets', () => {
    renderPage()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'gam' } })
    expect(screen.getByText('Gamma')).toBeTruthy()
    expect(screen.queryByText('Alpha')).toBeNull()
  })

  it('links datasets to their tags tab', () => {
    renderPage()
    expect(screen.getByText('Alpha').closest('a')!.getAttribute('href')).toBe('/admin/datasets/alpha?tab=tags')
  })
})

describe('AdminTags columns', () => {
  it('lists near misses with the column they almost match', () => {
    renderPage('/admin/tags?tab=columns')
    const row = rowOf('Tissue')
    expect(within(row).getByText('tissue')).toBeTruthy()
    expect(within(row).getByText('1')).toBeTruthy()
  })

  it('lists unused categorical columns, numeric ones on request', () => {
    renderPage('/admin/tags?tab=columns')
    expect(screen.getByText('leiden')).toBeTruthy()
    expect(screen.queryByText('total_counts')).toBeNull()
    fireEvent.click(screen.getByLabelText('Categorical only'))
    expect(screen.getByText('total_counts')).toBeTruthy()
  })

  it('expands an unused column to dataset links', () => {
    renderPage('/admin/tags?tab=columns')
    fireEvent.click(screen.getByText('leiden'))
    expect(screen.getByRole('link', { name: 'Alpha' }).getAttribute('href')).toBe('/admin/datasets/alpha?tab=tags')
  })
})
