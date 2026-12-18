import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminFields from './AdminFields'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, AdminField, FieldBinding, ObsColumn } from './types'

const listUnboundColumns = vi.hoisted(() => vi.fn())
vi.mock('./bindingsApi', () => ({
  setBinding: () => Promise.resolve(undefined),
  listUnboundColumns: () => listUnboundColumns(),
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
beforeEach(() => {
  listUnboundColumns.mockReset()
  listUnboundColumns.mockResolvedValue([
    { name: 'leiden', dataset_count: 1 },
    { name: 'author_cell_type', dataset_count: 1 },
    { name: 'total_counts', dataset_count: 1 },
  ])
})

const field = (key: string, label: string, suggested: string[], filter: AdminField['filter'] = null): AdminField =>
  ({ key, label, kind: 'schema', canonical: key, suggested, ontologies: [], release: null, has_terms: false, placeholders: [], description: null, filter }) as AdminField

// Assay is a turned-off filter; Organism is not a filter.
const fields: AdminField[] = [
  field('tissue', 'Tissue', ['organ'], { order: 10, enabled: true }),
  field('cell_type', 'Cell type', ['author_cell_type'], { order: 20, enabled: true }),
  field('disease', 'Disease', [], { order: 30, enabled: true }),
  field('assay', 'Assay', [], { order: 40, enabled: false }),
  field('organism', 'Organism', []),
]

const col = (name: string, dtype: ObsColumn['dtype'] = 'categorical', values: string[] = ['x']): ObsColumn => ({
  name, dtype, values: dtype === 'categorical' ? values : null,
})

type B = Partial<FieldBinding> & { field: string }
const bind = (x: B): FieldBinding => ({ state: 'auto', column: null, constant: null, values: null, problem: null, ...x })

function dataset(slug: string, name: string, collection_id: string | null, columns: ObsColumn[] | null, bindings: B[] = []): AdminDataset {
  return {
    id: slug, slug, name, collection_id, is_public: true, required_roles: [], bindings: bindings.map(bind),
    metadata: columns == null ? null : { obs_columns: columns, status: 'ok', n_obs: 10 },
  } as unknown as AdminDataset
}

// alpha: Tissue auto, Cell type set, Disease blocked, Organism constant.
// beta: Tissue auto, Cell type missing (suggestion author_cell_type), Disease broken.
// gamma: everything auto. delta: Disease a constant.
const datasets = [
  dataset(
    'alpha', 'Alpha', 'c1',
    [col('tissue', 'categorical', ['liver', 'lung']), col('author_cell_type', 'categorical', ['AE1', 'AE2']), col('leiden')],
    [
      { field: 'tissue', column: 'tissue', values: ['liver', 'lung'] },
      { field: 'cell_type', state: 'column', column: 'author_cell_type', values: ['AE1', 'AE2'] },
      { field: 'disease', state: 'none' },
      { field: 'assay' },
      { field: 'organism', state: 'constant', constant: 'Homo sapiens', values: ['Homo sapiens'] },
    ],
  ),
  dataset(
    'beta', 'Beta', 'c1',
    [col('tissue'), col('author_cell_type'), col('total_counts', 'numeric')],
    [
      { field: 'tissue', column: 'tissue' },
      { field: 'cell_type' },
      { field: 'disease', state: 'column', column: 'gone', problem: 'missing' },
      { field: 'assay' },
      { field: 'organism' },
    ],
  ),
  dataset(
    'gamma', 'Gamma', null,
    [col('tissue'), col('cell_type'), col('disease')],
    [
      { field: 'tissue', column: 'tissue' },
      { field: 'cell_type', column: 'cell_type' },
      { field: 'disease', column: 'disease' },
      { field: 'assay' },
      { field: 'organism' },
    ],
  ),
  dataset(
    'delta', 'Delta', null,
    [col('tissue'), col('cell_type')],
    [
      { field: 'tissue', column: 'tissue' },
      { field: 'cell_type', column: 'cell_type' },
      { field: 'disease', state: 'constant', constant: 'colitis', values: ['colitis'] },
      { field: 'assay' },
      { field: 'organism' },
    ],
  ),
  dataset('never', 'Never', null, null),
]

function renderPage(url = '/admin/fields?tab=mapping') {
  const value = {
    status: 'ready',
    datasets,
    collections: [{ id: 'c1', name: 'Coll One' }],
    datasources: [],
    replaceDataset: () => {},
    reload: async () => {},
    filters: [],
    fields,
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

  it('opens on Fields, with the field list above the homepage filters, ahead of Mapping and Columns', () => {
    renderPage('/admin/fields')
    expect(screen.getByRole('heading', { name: 'Fields', level: 4 })).toBeTruthy()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Fields', 'Mapping', 'Columns'])
    const list = screen.getByRole('heading', { name: 'Fields', level: 5 })
    expect(list.compareDocumentPosition(screen.getByRole('heading', { name: 'Homepage filters', level: 5 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Fields', selected: true })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Fields', level: 5 })).toBeTruthy()
    const intro = 'The fields of the Cell Explorer schema. Each dataset maps its columns onto these fields on its Field mapping tab.'
    expect(screen.getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === intro)).toBeTruthy()
  })

  it('opens Fields, with the homepage filters, from the old ?tab=filters', () => {
    renderPage('/admin/fields?tab=filters')
    expect(screen.getByRole('tab', { name: 'Fields', selected: true })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Homepage filters', level: 5 })).toBeTruthy()
  })

  it('falls back to Fields for an unknown tab', () => {
    renderPage('/admin/fields?tab=nope')
    expect(screen.getByRole('tab', { name: 'Fields', selected: true })).toBeTruthy()
  })
})

describe('AdminFields mapping', () => {
  it('has a column per turned-on filter only', () => {
    renderPage()
    expect(screen.queryByRole('columnheader', { name: /^Assay/ })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: /^Organism/ })).toBeNull()
  })

  it('heads each filter with its coverage', () => {
    renderPage()
    const header = (label: string) => screen.getByRole('columnheader', { name: new RegExp(`^${label}`) })
    expect(within(header('Tissue')).getByText('4 of 4')).toBeTruthy()
    expect(within(header('Cell type')).getByText('3 of 4 · 1 set')).toBeTruthy()
    expect(within(header('Disease')).getByText('2 of 4 · 1 set · 1 blocked · 1 broken')).toBeTruthy()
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

  it('marks a constant', () => {
    renderPage()
    const row = rowOf('Delta')
    expect(within(row).getByText('colitis')).toBeTruthy()
    expect(within(row).getByText('constant').className).toContain('gold')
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
    expect(await screen.findByLabelText('Cell type source')).toBeTruthy()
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
  it('lists suggested columns with the field they could feed', async () => {
    renderPage('/admin/fields?tab=columns')
    expect(screen.getByText('Suggested columns')).toBeTruthy()
    const row = rowOf('author_cell_type')
    expect(within(row).getByText('Cell type')).toBeTruthy()
    expect(within(row).getByText('1')).toBeTruthy()
  })

  it('lists unbound columns from the server, categorical ones by default', async () => {
    renderPage('/admin/fields?tab=columns')
    expect(await screen.findByText('leiden')).toBeTruthy()
    expect(listUnboundColumns).toHaveBeenCalled()
    expect(screen.queryByText('total_counts')).toBeNull()
    fireEvent.click(screen.getByLabelText('Categorical only'))
    expect(screen.getByText('total_counts')).toBeTruthy()
  })

  it('leaves suggested columns out of the unbound list', async () => {
    renderPage('/admin/fields?tab=columns')
    await screen.findByText('leiden')
    expect(screen.getAllByText('author_cell_type')).toHaveLength(1)
  })

  it('expands an unbound column to dataset links', async () => {
    renderPage('/admin/fields?tab=columns')
    fireEvent.click(await screen.findByText('leiden'))
    expect(screen.getByRole('link', { name: 'Alpha' }).getAttribute('href')).toBe('/admin/datasets/alpha?tab=fields')
  })

  it('says when the unbound columns cannot be loaded', async () => {
    listUnboundColumns.mockRejectedValue(new Error('Request failed (500)'))
    renderPage('/admin/fields?tab=columns')
    expect(await screen.findByText(/Request failed \(500\)/)).toBeTruthy()
  })
})
