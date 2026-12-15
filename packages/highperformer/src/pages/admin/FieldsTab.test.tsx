import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import FieldsTab from './tabs/FieldsTab'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, AdminField, FieldBinding, FieldMap, MapEntry, ObsColumn, ValueMap, ValueRow } from './types'

const setBinding = vi.hoisted(() => vi.fn())
vi.mock('./bindingsApi', () => ({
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
  for (const f of Object.values(vm)) f.mockReset()
  vm.getValueMap.mockResolvedValue({ fields: [], recorded: true })
  vm.listMapHistory.mockResolvedValue([])
  vm.runSuggestions.mockResolvedValue({ batch_id: 'b1', applied: 8, skipped: [] })
  vm.confirmSuggestions.mockResolvedValue({ batch_id: 'b1', applied: 3, skipped: [] })
  refreshMetadata.mockReset()
})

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

function renderTab(dataset: AdminDataset, reload = vi.fn(async () => {}), replaceDataset = vi.fn()) {
  const value = {
    status: 'ready', replaceDataset, reload, filters: [], saving: new Set<string>(), setSaving: () => {},
    datasets: [dataset], collections: [], datasources: [], fields,
  } as unknown as AdminData
  const ui = (d: AdminDataset) => (
    <MemoryRouter>
      <AdminDataContext.Provider value={value}>
        <FieldsTab dataset={d} />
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

// antd keeps a spaced, inert icon on rows that cannot expand.
const expander = (key: string) => row(key).querySelector('.ant-table-row-expand-icon:not(.ant-table-row-expand-icon-spaced)')
const tags = (key: string) => Array.from(within(row(key)).queryAllByText(/^\d+ \w+$/, { selector: '.ant-tag' }))

describe('FieldsTab value map', () => {
  it('loads the map and summarises each mapped field', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab(crc())
    await waitFor(() => expect(row('disease').textContent).toContain('0 of 3 mapped'))
    expect(vm.getValueMap).toHaveBeenCalledWith('alpha')
    expect(tags('disease').map((t) => t.textContent)).toEqual(['3 suggested'])
    expect(tags('disease')[0].className).toContain('blue')
    expect(row('cancer_type').textContent).toContain('2 of 5 mapped')
    expect(tags('cancer_type').map((t) => t.textContent)).toEqual(['1 suggested', '2 unmapped', '1 flagged', '1 orphaned'])
    expect(tags('cancer_type')[2].className).toContain('orange')
    // Organism feeds nothing here, so it has no map.
    expect(within(row('organism')).queryByText(/mapped/)).toBeNull()
  })

  it("expands a field's values with their suggested targets", async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab(crc())
    await waitFor(() => expect(row('disease').textContent).toContain('0 of 3 mapped'))
    fireEvent.click(within(row('disease')).getByRole('button', { name: /expand row/i }))
    expect(await screen.findByText('polyp of large intestine')).toBeTruthy()
    expect(screen.getByText('MONDO:0005575', { selector: 'code' })).toBeTruthy()
    expect(screen.getByText('normal')).toBeTruthy()
  })

  it('confirms the suggestions of a field and reloads the map', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab(crc())
    await waitFor(() => expect(row('disease').textContent).toContain('0 of 3 mapped'))
    fireEvent.click(within(row('disease')).getByRole('button', { name: /expand row/i }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm 3 suggestions' }))
    await waitFor(() => expect(vm.getValueMap).toHaveBeenCalledTimes(2))
    expect(vm.confirmSuggestions).toHaveBeenCalledWith('alpha', 'disease', null)
    await waitFor(() => expect(vm.listMapHistory).toHaveBeenCalledTimes(2))
  })

  it('shows the map history card below the fields', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab(crc())
    expect(await screen.findByText('Map history')).toBeTruthy()
    expect(vm.listMapHistory).toHaveBeenCalledWith('alpha')
  })

  it('suggests for every field from the card header, then reloads the map', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab(crc())
    await waitFor(() => expect(row('disease').textContent).toContain('0 of 3 mapped'))
    fireEvent.click(screen.getByRole('button', { name: 'Suggest all' }))
    await waitFor(() => expect(vm.getValueMap).toHaveBeenCalledTimes(2))
    expect(vm.runSuggestions).toHaveBeenCalledWith('alpha', null)
  })

  it('reloads the map after a binding change', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    const dataset = crc()
    // A reload hands the tab a fresh dataset, as the admin context does.
    let rerender: (d: AdminDataset) => void = () => {}
    const reload = vi.fn(async () => rerender({ ...dataset }))
    rerender = renderTab(dataset, reload).rerender
    await waitFor(() => expect(vm.getValueMap).toHaveBeenCalledTimes(1))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Organism source' }))
    fireEvent.click(await screen.findByText('Constant…'))
    const input = await screen.findByRole('textbox', { name: 'Organism constant' })
    fireEvent.change(input, { target: { value: 'Homo sapiens' } })
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })
    await waitFor(() => expect(reload).toHaveBeenCalled())
    await waitFor(() => expect(vm.getValueMap).toHaveBeenCalledTimes(2))
  })

  it('asks for a metadata refresh when values are not recorded yet', async () => {
    vm.getValueMap.mockResolvedValue({ fields: [], recorded: false })
    const refreshed = { ...crc(), name: 'refreshed' }
    refreshMetadata.mockResolvedValue(refreshed)
    const { replaceDataset } = renderTab(crc())
    expect(await screen.findByText("Values not recorded yet — refresh this dataset's metadata.")).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Refresh metadata/ }))
    await waitFor(() => expect(replaceDataset).toHaveBeenCalledWith(refreshed))
    expect(refreshMetadata).toHaveBeenCalledWith('alpha')
  })

  it('offers no summary or values for column fields until values are recorded; a constant stays mappable', async () => {
    vm.getValueMap.mockResolvedValue({
      recorded: false,
      fields: [
        fmap('disease', [], { column: 'medical_condition', ontologies: ['MONDO', 'PATO'] }),
        fmap('organism', [vrow('Homo sapiens', 100)], { column: null, constant: 'Homo sapiens' }),
      ],
    })
    renderTab(crc())
    expect(await screen.findByText("Values not recorded yet — refresh this dataset's metadata.")).toBeTruthy()
    await waitFor(() => expect(row('organism').textContent).toContain('0 of 1 mapped'))
    expect(expander('organism')).toBeTruthy()
    expect(row('disease').textContent).not.toContain('mapped')
    expect(expander('disease')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Suggest all' })).toBeNull()
  })

  it('says when the map fails to load', async () => {
    vm.getValueMap.mockImplementation(async () => { throw new Error('Request failed (500)') })
    renderTab(crc())
    expect(await screen.findByText('Value map: Request failed (500)')).toBeTruthy()
  })
})
