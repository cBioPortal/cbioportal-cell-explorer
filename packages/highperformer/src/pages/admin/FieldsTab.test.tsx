import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import FieldsTab from './tabs/FieldsTab'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, AdminField, FieldBinding, ObsColumn } from './types'

const setBinding = vi.hoisted(() => vi.fn())
vi.mock('./bindingsApi', () => ({
  setBinding: (...args: unknown[]) => {
    setBinding(...args)
    return Promise.resolve({ field: 'organism', state: 'constant', column: null, constant: 'Homo sapiens', values: ['Homo sapiens'], problem: null })
  },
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
beforeEach(() => setBinding.mockReset())

const field = (key: string, label: string, filter: AdminField['filter'] = null, canonical = key): AdminField =>
  ({ key, label, kind: 'schema', canonical, suggested: [], ontologies: [], release: null, description: null, filter }) as AdminField

// In the order the server lists fields: filters by order, then the rest by key.
const fields: AdminField[] = [
  field('tissue', 'Tissue', { order: 1, enabled: true }),
  field('cell_type', 'Cell type', { order: 2, enabled: true }),
  field('disease', 'Disease', { order: 3, enabled: true }),
  field('assay', 'Assay', { order: 4, enabled: true }),
  field('cancer_type', 'Cancer type', { order: 5, enabled: false }),
  field('is_primary', 'Is primary data', null, 'is_primary_data'),
  field('organism', 'Organism'),
  field('sex', 'Sex'),
]

const col = (name: string, dtype: ObsColumn['dtype'], values: string[] | null = null): ObsColumn =>
  ({ name, dtype, values, cardinality: values?.length ?? null })

type B = Partial<FieldBinding> & { field: string }
const bind = (x: B): FieldBinding => ({ state: 'auto', column: null, constant: null, values: null, problem: null, ...x })

const sample = [
  col('n_counts', 'numeric'),
  col('tissue', 'categorical', ['lung']),
  col('Tissue', 'categorical', ['Lung']),
  col('cell_type', 'categorical', ['a', 'b']),
  col('author_cell_type', 'categorical', ['AE1']),
  col('ALK_Status', 'categorical', ['MUTATED', 'WT']),
  col('is_primary_data', 'numeric'),
  col('sex', 'categorical', ['female']),
]
// Tissue auto, Cell type set, Disease blocked, Assay missing (auto, nothing), Cancer type bound to a gone column,
// Organism a constant, Sex auto, Is primary data auto with nothing.
const sampleBindings: B[] = [
  { field: 'tissue', column: 'tissue', values: ['lung'] },
  { field: 'cell_type', state: 'column', column: 'author_cell_type', values: ['AE1'] },
  { field: 'disease', state: 'none' },
  { field: 'assay' },
  { field: 'cancer_type', state: 'column', column: 'gone', problem: 'missing' },
  { field: 'is_primary' },
  { field: 'organism', state: 'constant', constant: 'Homo sapiens', values: ['Homo sapiens'] },
  { field: 'sex', column: 'sex', values: ['female'] },
]

function ds(obs_columns: ObsColumn[] | null, bindings: B[] = sampleBindings): AdminDataset {
  return {
    id: 'alpha',
    slug: 'alpha',
    name: 'Alpha',
    bindings: bindings.map(bind),
    metadata: obs_columns == null ? null : { obs_columns, status: 'ok' },
  } as unknown as AdminDataset
}

function renderTab(dataset: AdminDataset, reload = vi.fn(async () => {})) {
  const value = {
    status: 'ready', replaceDataset: () => {}, reload, filters: [], saving: new Set<string>(), setSaving: () => {},
    datasets: [dataset], collections: [], datasources: [], fields,
  } as unknown as AdminData
  render(
    <MemoryRouter>
      <AdminDataContext.Provider value={value}>
        <FieldsTab dataset={dataset} />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
  return { reload }
}

const row = (key: string) => screen.getByTestId(`field-${key}`)

describe('FieldsTab', () => {
  it('lists every field in the server order, a source picker on each', () => {
    renderTab(ds(sample))
    const keys = screen.getAllByTestId(/^field-/).map((el) => el.dataset.testid)
    expect(keys).toEqual(sampleBindings.map((b) => `field-${b.field}`))
    for (const f of fields) expect(within(row(f.key)).getByLabelText(`${f.label} source`)).toBeTruthy()
    expect(screen.getByText("Where each field's values come from in this dataset. Changes save immediately.")).toBeTruthy()
  })

  it('tags the four turned-on filters', () => {
    renderTab(ds(sample))
    const tagged = screen.getAllByText('filter', { selector: '.ant-tag' }).map((t) => t.closest('[data-testid]')!.getAttribute('data-testid'))
    expect(tagged).toEqual(['field-tissue', 'field-cell_type', 'field-disease', 'field-assay'])
    expect(within(row('cancer_type')).getByText('filter (off)')).toBeTruthy()
    expect(within(row('organism')).queryByText(/^filter/)).toBeNull()
  })

  it('shows the values of the column feeding an auto or set field', () => {
    renderTab(ds(sample))
    expect(within(row('tissue')).getByText('tissue', { selector: 'code' })).toBeTruthy()
    expect(within(row('tissue')).getByText('lung')).toBeTruthy()
    expect(within(row('cell_type')).getByText('author_cell_type', { selector: 'code' })).toBeTruthy()
    expect(within(row('cell_type')).getByText('AE1')).toBeTruthy()
    expect(within(row('sex')).getByText('female')).toBeTruthy()
  })

  it('shows a constant with the gold tag and its value', () => {
    renderTab(ds(sample))
    const tag = within(row('organism')).getByText('constant', { selector: '.ant-tag' })
    expect(tag.className).toContain('gold')
    expect(within(row('organism')).getByText('Homo sapiens', { selector: '.ant-tag' })).toBeTruthy()
  })

  it('says when the bound column is missing in this store', () => {
    renderTab(ds(sample))
    expect(row('cancer_type').textContent).toContain('Column gone is missing in this store.')
  })

  it('says when the bound column cannot feed a field', () => {
    renderTab(ds(sample, [{ field: 'cancer_type', state: 'column', column: 'ALK_Status', problem: 'ineligible' }]))
    expect(row('cancer_type').textContent).toContain('Column ALK_Status has no recorded values')
  })

  it('says when a field is blocked', () => {
    renderTab(ds(sample))
    expect(within(row('disease')).getByText('Blocked: this dataset has no Disease filter.')).toBeTruthy()
  })

  it('asks for a column for a filter nothing feeds', () => {
    renderTab(ds(sample))
    expect(row('assay').textContent).toContain('Choose a column.')
  })

  it('asks for a column for a column binding with no column', () => {
    renderTab(ds(sample, [{ field: 'assay', state: 'column' }]))
    expect(row('assay').textContent).toContain('Choose a column.')
  })

  it('does not nag about a non-filter field nothing feeds, but says why auto skipped its column', () => {
    renderTab(ds(sample))
    expect(row('is_primary').textContent).not.toContain('Choose a column')
    expect(row('is_primary').textContent).toContain('is_primary_data has no recorded values')
  })

  it('says when the canonical column is used by another field', () => {
    renderTab(ds([col('assay', 'categorical', ['x'])], [{ field: 'tissue', state: 'column', column: 'assay' }, { field: 'assay' }]))
    expect(row('assay').textContent).toContain('Choose a column. assay is used by Tissue.')
  })

  it('saves a constant and reloads so the values update', async () => {
    const { reload } = renderTab(ds(sample, [{ field: 'organism' }]))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Organism source' }))
    fireEvent.click(await screen.findByText('Constant…'))
    const input = await screen.findByRole('textbox', { name: 'Organism constant' })
    fireEvent.change(input, { target: { value: 'Homo sapiens' } })
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(setBinding).toHaveBeenCalledWith('alpha', 'organism', { state: 'constant', constant: 'Homo sapiens' })
  })

  it('lists other columns (bound to no field), categorical by default', () => {
    renderTab(ds(sample))
    const other = screen.getByTestId('other-columns')
    expect(within(other).getByText('ALK_Status')).toBeTruthy()
    expect(within(other).getByText('cell_type')).toBeTruthy()
    expect(within(other).getByText('Tissue')).toBeTruthy()
    expect(within(other).queryByText('tissue')).toBeNull()
    expect(within(other).queryByText('sex')).toBeNull()
    expect(within(other).queryByText('n_counts')).toBeNull()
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
    renderTab(ds([col('cell_type', 'categorical', values)], [{ field: 'cell_type', column: 'cell_type', values }]))
    expect(screen.getAllByText(/^v\d+$/)).toHaveLength(20)
    fireEvent.click(screen.getByText('show all (30)'))
    expect(screen.getAllByText(/^v\d+$/)).toHaveLength(30)
  })

  it('says not harvested when the first harvest failed', () => {
    const failed = {
      id: 'alpha', slug: 'alpha', name: 'Alpha', bindings: [],
      metadata: { status: 'error', fetched_at: null, obs_columns: [] },
    } as unknown as AdminDataset
    renderTab(failed)
    expect(screen.getByText('Not harvested yet')).toBeTruthy()
  })

  it('still lists fields when metadata is missing, so a constant can be set', async () => {
    renderTab(ds(null, [{ field: 'tissue' }, { field: 'organism' }]))
    expect(screen.getAllByTestId(/^field-/)).toHaveLength(2)
    expect(within(screen.getByTestId('other-columns')).getByText('Not harvested yet')).toBeTruthy()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Organism source' }))
    fireEvent.click(await screen.findByText('Constant…'))
    const input = await screen.findByRole('textbox', { name: 'Organism constant' })
    fireEvent.change(input, { target: { value: 'Homo sapiens' } })
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })
    await waitFor(() => expect(setBinding).toHaveBeenCalledWith('alpha', 'organism', { state: 'constant', constant: 'Homo sapiens' }))
  })

  it('shows a constant already set on an unharvested dataset', () => {
    renderTab(ds(null, [{ field: 'organism', state: 'constant', constant: 'Homo sapiens', values: ['Homo sapiens'] }]))
    const tag = within(row('organism')).getByText('constant', { selector: '.ant-tag' })
    expect(tag.className).toContain('gold')
    expect(within(row('organism')).getByText('Homo sapiens', { selector: '.ant-tag' })).toBeTruthy()
  })
})
