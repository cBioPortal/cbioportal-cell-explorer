import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import FieldsTab from './tabs/FieldsTab'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, AdminField, FieldBinding, FieldMap, MapEntry, ObsColumn, ValueMap, ValueRow } from './types'

const setBinding = vi.hoisted(() => vi.fn())
const setIdColumn = vi.hoisted(() => vi.fn())
vi.mock('./bindingsApi', () => ({
  setIdColumn: (...args: unknown[]) => {
    setIdColumn(...args)
    return Promise.resolve({ field: 'cell_type', state: 'column', column: 'author_cell_type', constant: null, values: ['AE1'], problem: null, id_column: args[2], id_problem: null })
  },
  setBinding: (...args: unknown[]) => {
    setBinding(...args)
    return Promise.resolve({ field: 'organism', state: 'constant', column: null, constant: 'Homo sapiens', values: ['Homo sapiens'], problem: null })
  },
}))

const vm = vi.hoisted(() => ({
  getValueMap: vi.fn(),
  runSuggestions: vi.fn(),
  setValues: vi.fn(),
  confirmSuggestions: vi.fn(),
  valueHistory: vi.fn(),
  listMapHistory: vi.fn(),
  undoBatch: vi.fn(),
  restoreMap: vi.fn(),
  searchTerms: vi.fn(),
}))
vi.mock('./valueMapApi', () => vm)

const refreshMetadata = vi.hoisted(() => vi.fn())
vi.mock('./saveDataset', () => ({ refreshMetadata }))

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
  setBinding.mockReset()
  setIdColumn.mockReset()
  for (const f of Object.values(vm)) f.mockReset()
  vm.getValueMap.mockResolvedValue({ fields: [], recorded: true })
  vm.listMapHistory.mockResolvedValue([])
  vm.runSuggestions.mockResolvedValue({ batch_id: 'b1', applied: 8, skipped: [] })
  vm.confirmSuggestions.mockResolvedValue({ batch_id: 'b1', applied: 3, skipped: [] })
  refreshMetadata.mockReset()
})

const field = (key: string, label: string, filter: AdminField['filter'] = null, canonical = key, ontologies: string[] = []): AdminField =>
  ({ key, label, kind: 'schema', canonical, suggested: [], ontologies, release: null, has_terms: false, placeholders: [], description: null, filter }) as AdminField

// In the order the server lists fields: filters by order, then the rest by key.
const fields: AdminField[] = [
  field('tissue', 'Tissue', { order: 1, enabled: true }),
  field('cell_type', 'Cell type', { order: 2, enabled: true }, 'cell_type', ['CL']),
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

/** Opens the Other columns section, which starts closed. */
const openOthers = () => fireEvent.click(screen.getByRole('button', { name: /Other columns/ }))

function renderTab(
  dataset: AdminDataset,
  reload = vi.fn(async () => {}),
  replaceDataset = vi.fn(),
  props: { store?: string; version?: number; onChanged?: () => Promise<void> } = {},
) {
  const value = {
    status: 'ready', replaceDataset, reload, filters: [], saving: new Set<string>(), setSaving: () => {},
    datasets: [dataset], collections: [], datasources: [], fields,
  } as unknown as AdminData
  const ui = (d: AdminDataset) => (
    <MemoryRouter>
      <AdminDataContext.Provider value={value}>
        <FieldsTab dataset={d} {...props} />
      </AdminDataContext.Provider>
    </MemoryRouter>
  )
  const { rerender } = render(ui(dataset))
  return { reload, replaceDataset, rerender: (d: AdminDataset) => rerender(ui(d)) }
}

const row = (key: string) => screen.getByTestId(`field-${key}`)

describe('FieldsTab', () => {
  it('lists every field in the server order, a source picker on each', () => {
    renderTab(ds(sample))
    const keys = screen.getAllByTestId(/^field-/).map((el) => el.dataset.testid)
    expect(keys).toEqual(sampleBindings.map((b) => `field-${b.field}`))
    for (const f of fields) expect(within(row(f.key)).getByLabelText(`${f.label} source`)).toBeTruthy()
    const head = screen.getByRole('link', { name: 'Fields page' }).closest('.ant-card-head-title') as HTMLElement
    expect(head.textContent).toContain('Fields of the Cell Explorer schema, defined on the Fields page. Each reads from a column of this dataset.')
    expect(head.style.whiteSpace).toBe('normal')
    expect(screen.getByRole('link', { name: 'Fields page' }).getAttribute('href')).toBe('/admin/fields')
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
    expect(row('cancer_type').textContent).toContain('Column gone is missing in this version.')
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
    expect(setBinding).toHaveBeenCalledWith('alpha', 'organism', { state: 'constant', constant: 'Homo sapiens' }, undefined)
  })

  it('on a draft, saves the link to that draft and reloads through the page', async () => {
    const onChanged = vi.fn(async () => {})
    const { reload } = renderTab(ds(sample, [{ field: 'organism' }]), undefined, undefined, { store: 'draft', onChanged })
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Organism source' }))
    fireEvent.click(await screen.findByText('Constant…'))
    const input = await screen.findByRole('textbox', { name: 'Organism constant' })
    fireEvent.change(input, { target: { value: 'Homo sapiens' } })
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(setBinding).toHaveBeenCalledWith('alpha', 'organism', { state: 'constant', constant: 'Homo sapiens' }, 'draft')
    expect(reload).not.toHaveBeenCalled()
  })

  it('shows no note about versions; the page tags the tab instead', () => {
    renderTab(ds(sample), undefined, undefined, { store: 'draft', version: 2 })
    expect(screen.queryByText(/column links apply to|this draft|active store|activate it/)).toBeNull()
  })

  it('keeps Other columns closed, showing how many there are, until opened', () => {
    renderTab(ds(sample))
    expect(screen.queryByTestId('other-columns')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Other columns · \d+/ }))
    expect(within(screen.getByTestId('other-columns')).getByText('ALK_Status')).toBeTruthy()
  })

  it('lists other columns (bound to no field), categorical by default', () => {
    renderTab(ds(sample))
    openOthers()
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
    openOthers()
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
    openOthers()
    expect(within(screen.getByTestId('other-columns')).getByText('Not harvested yet')).toBeTruthy()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Organism source' }))
    fireEvent.click(await screen.findByText('Constant…'))
    const input = await screen.findByRole('textbox', { name: 'Organism constant' })
    fireEvent.change(input, { target: { value: 'Homo sapiens' } })
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })
    await waitFor(() => expect(setBinding).toHaveBeenCalledWith('alpha', 'organism', { state: 'constant', constant: 'Homo sapiens' }, undefined))
  })

  it('shows a constant already set on an unharvested dataset', () => {
    renderTab(ds(null, [{ field: 'organism', state: 'constant', constant: 'Homo sapiens', values: ['Homo sapiens'] }]))
    const tag = within(row('organism')).getByText('constant', { selector: '.ant-tag' })
    expect(tag.className).toContain('gold')
    expect(within(row('organism')).getByText('Homo sapiens', { selector: '.ant-tag' })).toBeTruthy()
  })

  it('says why a column has no recorded values', () => {
    renderTab(ds(sample, [{ field: 'cancer_type', state: 'column', column: 'ALK_Status', problem: 'ineligible' }]))
    expect(row('cancer_type').textContent).toContain('over 1,000 categories')
  })
})

const entry = (target: string, label: string | null, x: Partial<MapEntry> = {}): MapEntry => ({
  target, label, status: 'suggested', source: 'term_match', release: null, flag: null, replaced_by: null,
  updated_by: 'system', updated_at: '2026-12-15T10:00:00Z', ...x,
})
const vrow = (value: string, cells: number, e: MapEntry | null = null): ValueRow => ({ value, cells, entry: e })
const fmap = (field: string, values: ValueRow[], x: Partial<FieldMap>): FieldMap => ({
  field, column: field, constant: null, ontologies: [], release: null, placeholders: ['unknown'], values, orphaned: [],
  counts: {
    mapped: values.filter((v) => v.entry?.status === 'confirmed').length,
    suggested: values.filter((v) => v.entry?.status === 'suggested').length,
    unmapped: values.filter((v) => !v.entry).length,
    flagged: values.filter((v) => v.entry?.flag).length,
  },
  ...x,
})

// The CRC atlas: disease from medical_condition (3 values, all suggested), cancer type (5 values).
const crcMap: ValueMap = {
  recorded: true,
  fields: [
    fmap('disease', [
      vrow('colorectal cancer', 2_900_000, entry('MONDO:0005575', 'colorectal cancer')),
      vrow('colorectal polyp', 200_000, entry('MONDO:0021392', 'polyp of large intestine')),
      vrow('healthy', 1_200_000, entry('PATO:0000461', 'normal')),
    ], { column: 'medical_condition', ontologies: ['MONDO', 'PATO'] }),
    fmap('cancer_type', [
      vrow('COAD', 2_100_000, entry('COAD', 'Colon Adenocarcinoma', { status: 'confirmed' })),
      vrow('READ', 800_000, entry('READ', 'Rectal Adenocarcinoma', { status: 'confirmed', flag: 'older_release' })),
      vrow('COAD polyp', 150_000),
      vrow('READ polyp', 50_000),
      vrow('normal', 1_200_000, entry('na', null, { source: 'placeholder' })),
    ], {
      ontologies: ['OncoTree'], placeholders: ['unknown', 'na'],
      orphaned: [vrow('colon', 0, entry('COAD', 'Colon Adenocarcinoma', { status: 'confirmed' }))],
    }),
  ],
}

const crc = () => ds(
  [col('medical_condition', 'categorical', ['colorectal cancer', 'colorectal polyp', 'healthy']), col('cancer_type', 'categorical', ['COAD'])],
  [{ field: 'disease', state: 'column', column: 'medical_condition' }, { field: 'cancer_type', column: 'cancer_type' }, { field: 'organism' }],
)

describe('FieldsTab without the value map', () => {
  it('has no value-map parts', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab(crc())
    expect(row('disease')).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).not.toContain('Mapping')
    expect(screen.queryByRole('button', { name: 'Suggest all' })).toBeNull()
    expect(screen.queryByRole('button', { name: /expand row/i })).toBeNull()
    expect(screen.queryByText('Map history')).toBeNull()
    await new Promise((r) => setTimeout(r, 0))
    expect(vm.getValueMap).not.toHaveBeenCalled()
  })
})

describe('FieldsTab IDs from', () => {
  const idsRow = (key: string) => within(row(key))

  it('has an IDs from column with help', async () => {
    renderTab(ds(sample))
    expect(screen.getByRole('columnheader', { name: /IDs from/ })).toBeTruthy()
    fireEvent.mouseEnter(screen.getByRole('img', { name: 'About IDs from' }))
    expect(await screen.findByText(
      'Optional. A column that holds an ontology ID for each value. Suggest uses these IDs first. Set it only when the dataset has one.',
    )).toBeTruthy()
  })

  it('offers a picker only for a field that reads from a column and has an ontology', () => {
    renderTab(ds(sample))
    expect(idsRow('cell_type').getByRole('combobox', { name: 'Cell type IDs from' })).toBeTruthy()
    expect(idsRow('organism').queryByRole('combobox', { name: 'Organism IDs from' })).toBeNull()
    expect(idsRow('sex').queryByRole('combobox', { name: 'Sex IDs from' })).toBeNull()
  })

  it('lists categorical columns other than the one the field reads, and saves the choice', async () => {
    const { reload } = renderTab(ds(sample))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Cell type IDs from' }))
    const listbox = await screen.findByRole('listbox')
    expect(within(listbox.parentElement!).queryByText('author_cell_type')).toBeNull()
    expect(within(listbox.parentElement!).queryByText('n_counts')).toBeNull()
    fireEvent.click((await screen.findAllByTitle('ALK_Status'))[0])
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(setIdColumn).toHaveBeenCalledWith('alpha', 'cell_type', 'ALK_Status', undefined)
  })

  it('clears the IDs column', async () => {
    const bindings = sampleBindings.map((b) => (b.field === 'cell_type' ? { ...b, id_column: 'ALK_Status' } : b))
    const { reload } = renderTab(ds(sample, bindings))
    const clear = row('cell_type').querySelector('.ant-select-clear')!
    fireEvent.mouseDown(clear)
    fireEvent.click(clear)
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(setIdColumn).toHaveBeenCalledWith('alpha', 'cell_type', null, undefined)
  })

  it('notes an IDs column missing in this version', () => {
    const bindings = sampleBindings.map((b) =>
      b.field === 'cell_type' ? { ...b, id_column: 'gone_ids', id_problem: 'missing' as const } : b)
    renderTab(ds(sample, bindings))
    expect(row('cell_type').textContent).toContain('IDs column gone_ids is missing in this version.')
  })
})
