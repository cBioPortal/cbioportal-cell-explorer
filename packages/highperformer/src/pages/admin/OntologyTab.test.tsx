import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import OntologyTab, { pickField } from './tabs/OntologyTab'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, AdminField, FieldMap, MapEntry, ValueMap, ValueRow } from './types'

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
const getReference = vi.hoisted(() => vi.fn())
vi.mock('./ontologyApi', () => ({ getReference }))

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
  getReference.mockReset().mockResolvedValue({ sources: [], fields: [] })
  for (const f of Object.values(vm)) f.mockReset()
  vm.listMapHistory.mockResolvedValue([])
  vm.runSuggestions.mockResolvedValue({ batch_id: 'b1', applied: 8, skipped: [] })
  vm.confirmSuggestions.mockResolvedValue({ batch_id: 'b1', applied: 3, skipped: [] })
  refreshMetadata.mockReset()
})

const field = (key: string, label: string, kind: AdminField['kind'] = 'schema'): AdminField =>
  ({ key, label, kind, canonical: key, suggested: [], ontologies: [], release: null, has_terms: false, placeholders: [], description: null, filter: null }) as AdminField
const fields: AdminField[] = [
  field('tissue', 'Tissue'),
  field('disease', 'Disease'),
  field('cancer_type', 'Cancer type'),
  field('organism', 'Organism'),
  field('is_primary', 'Is primary data'),
  field('treatment', 'Treatment', 'custom'),
]

const entry = (target: string, label: string | null, x: Partial<MapEntry> = {}): MapEntry => ({
  target, label, status: 'suggested', source: 'term_match', release: null, flag: null, replaced_by: null,
  updated_by: 'system', updated_at: '2026-12-15T10:00:00Z', ...x,
})
const vrow = (value: string, cells: number, e: MapEntry | null = null): ValueRow => ({ value, cells, entry: e })
const fmap = (key: string, values: ValueRow[], x: Partial<FieldMap> = {}): FieldMap => ({
  field: key, column: key, constant: null, ontologies: [], release: null, placeholders: ['unknown'], values, orphaned: [],
  counts: {
    mapped: values.filter((v) => v.entry?.status === 'confirmed').length,
    suggested: values.filter((v) => v.entry?.status === 'suggested').length,
    unmapped: values.filter((v) => !v.entry).length,
    flagged: values.filter((v) => v.entry?.flag).length,
  },
  ...x,
})

const tissue = fmap('tissue', [
  vrow('colon', 3_200_000, entry('UBERON:0001155', 'colon', { status: 'confirmed' })),
  vrow('liver', 405_000, entry('UBERON:0002107', 'liver', { status: 'confirmed' })),
], { release: 'UBERON v2026-04-01' })
const disease = fmap('disease', [
  vrow('colorectal cancer', 2_900_000, entry('MONDO:0005575', 'colorectal cancer')),
  vrow('colorectal polyp', 200_000, entry('MONDO:0021392', 'polyp of large intestine')),
  vrow('healthy', 1_200_000, entry('PATO:0000461', 'normal')),
], { column: 'medical_condition', release: 'MONDO v2026-05-05' })
const cancerType = fmap('cancer_type', [
  vrow('COAD', 2_100_000, entry('COAD', 'Colon Adenocarcinoma', { status: 'confirmed' })),
  vrow('READ', 800_000, entry('READ', 'Rectal Adenocarcinoma', { status: 'confirmed', flag: 'older_release' })),
  vrow('COAD polyp', 150_000),
  vrow('READ polyp', 50_000),
  vrow('normal', 1_200_000, entry('na', null, { source: 'placeholder' })),
], { placeholders: ['unknown', 'na'] })
const crcMap: ValueMap = { recorded: true, fields: [tissue, disease, cancerType] }

const dataset = { id: 'alpha', slug: 'alpha', name: 'Alpha', bindings: [], metadata: { status: 'ok', obs_columns: [] } } as unknown as AdminDataset

function Location() {
  return <div data-testid="location">{useLocation().search}</div>
}

function renderTab(
  search = '',
  onOpen = vi.fn(),
  replaceDataset = vi.fn(),
  bindings: AdminDataset['bindings'] = [],
  onMapChanged = vi.fn(),
  store?: string,
  tagVersion?: number,
) {
  const value = {
    status: 'ready', replaceDataset, reload: vi.fn(), filters: [], saving: new Set<string>(), setSaving: () => {},
    datasets: [dataset], collections: [], datasources: [], fields,
  } as unknown as AdminData
  const ui = (d: AdminDataset) => (
    <MemoryRouter initialEntries={[`/admin/datasets/alpha${search}`]}>
      <AdminDataContext.Provider value={value}>
        <OntologyTab dataset={d} onOpen={onOpen} onMapChanged={onMapChanged} store={store} tagVersion={tagVersion} />
        <Location />
      </AdminDataContext.Provider>
    </MemoryRouter>
  )
  const { rerender } = render(ui({ ...dataset, bindings }))
  return { onOpen, replaceDataset, onMapChanged, rerender: (d: AdminDataset) => rerender(ui(d)) }
}

const item = (key: string) => screen.getByTestId(`ontology-field-${key}`)
const heading = async () => (await screen.findByTestId('ontology-pane-title')).textContent
const selectedFilter = () => document.querySelector('.ant-segmented-item-selected')?.textContent

describe('pickField', () => {
  it('keeps a listed field', () => expect(pickField(crcMap, 'cancer_type')).toBe('cancer_type'))
  it('falls back to the first field with work', () => expect(pickField(crcMap, 'nope')).toBe('disease'))
  it('falls back to the first field when all are mapped', () => expect(pickField({ recorded: true, fields: [tissue] }, null)).toBe('tissue'))
  it('is null with no fields', () => expect(pickField({ recorded: true, fields: [] }, null)).toBeNull())
  it('lists only constants until values are recorded', () => {
    const map = { recorded: false, fields: [fmap('disease', []), fmap('organism', [vrow('Homo sapiens', 9)], { column: null, constant: 'Homo sapiens' })] }
    expect(pickField(map, 'disease')).toBe('organism')
  })
})

/** Suggest for every field, from the Suggest button's menu. */
async function suggestAllFields() {
  fireEvent.click(screen.getByRole('button', { name: 'More suggest options' }))
  fireEvent.click(await screen.findByText('Suggest for all fields'))
}

describe('OntologyTab', () => {
  it('lists bound fields with counts and unbound schema fields', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab()
    await waitFor(() => expect(item('tissue').textContent).toContain('2/2'))
    expect(item('disease').textContent).toContain('0/3 · 3 sugg.')
    expect(item('cancer_type').textContent).toContain('2/5 · 1 sugg.')
    expect(screen.queryByTestId('attention-tissue')).toBeNull()
    expect(screen.queryByTestId('attention-disease')).toBeNull()
    expect(screen.getByTestId('attention-cancer_type')).toBeTruthy()
    expect(screen.getByText('Fields with values')).toBeTruthy()
    expect(screen.getByText('No values')).toBeTruthy()
    expect(item('organism').textContent).toContain('—')
    expect(item('is_primary').textContent).toContain('—')
    expect(screen.queryByTestId('ontology-field-treatment')).toBeNull()
    expect(vm.getValueMap).toHaveBeenCalledWith('alpha', undefined)
  })

  it('shows the selected field and writes it to the URL', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab()
    expect(await heading()).toBe('Disease')
    expect(screen.getByText('medical_condition', { selector: 'code' })).toBeTruthy()
    expect(screen.getByText(/MONDO v2026-05-05/)).toBeTruthy()
    fireEvent.click(item('cancer_type'))
    expect(await heading()).toBe('Cancer type')
    expect(screen.getByTestId('location').textContent).toBe('?field=cancer_type')
    expect(document.querySelector('tr[data-row-key="COAD polyp"]')).toBeTruthy()
  })

  it('opens the field named in the URL, or the default', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab('?field=cancer_type')
    expect(await heading()).toBe('Cancer type')
    cleanup()
    renderTab('?field=nope')
    expect(await heading()).toBe('Disease')
  })

  it('opens the field named in the URL', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab('?field=tissue')
    expect(await heading()).toBe('Tissue')
  })

  it('falls back when the selected field leaves the map', async () => {
    vm.getValueMap.mockResolvedValueOnce(crcMap).mockResolvedValue({ recorded: true, fields: [tissue, disease] })
    renderTab('?field=cancer_type')
    expect(await heading()).toBe('Cancer type')
    await suggestAllFields()
    await waitFor(() => expect(vm.getValueMap).toHaveBeenCalledTimes(2))
    await waitFor(async () => expect(await heading()).toBe('Disease'))
  })

  it('tells the page when the map changes, so the level chip refreshes', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    const { onMapChanged } = renderTab()
    expect(await heading()).toBe('Disease')
    expect(onMapChanged).not.toHaveBeenCalled()
    await suggestAllFields()
    await waitFor(() => expect(onMapChanged).toHaveBeenCalled())
  })

  it('resets the status filter when the field changes', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab()
    expect(await heading()).toBe('Disease')
    fireEvent.click(screen.getByText('Mapped 0'))
    expect(selectedFilter()).toBe('Mapped 0')
    fireEvent.click(item('cancer_type'))
    expect(await heading()).toBe('Cancer type')
    expect(selectedFilter()).toBe('All 5')
  })

  it('keeps the filter through a reload and says when it leaves nothing', async () => {
    const mapped = fmap('cancer_type', cancerType.values.map((v) => (v.entry ? v : { ...v, entry: entry('na', null, { status: 'confirmed' }) })), { placeholders: ['unknown', 'na'] })
    vm.getValueMap.mockResolvedValueOnce(crcMap).mockResolvedValue({ recorded: true, fields: [tissue, disease, mapped] })
    renderTab('?field=cancer_type')
    expect(await heading()).toBe('Cancer type')
    fireEvent.click(screen.getByText('Unmapped 2'))
    fireEvent.click(screen.getByRole('button', { name: 'Suggest' }))
    await waitFor(() => expect(screen.getByText('Unmapped 0')).toBeTruthy())
    expect(selectedFilter()).toBe('Unmapped 0')
    expect(screen.getByText('No unmapped values')).toBeTruthy()
  })

  it('shows the refresh notice and still lists constant fields', async () => {
    vm.getValueMap.mockResolvedValue({
      recorded: false,
      fields: [fmap('disease', [], { column: 'medical_condition' }), fmap('organism', [vrow('Homo sapiens', 100)], { column: null, constant: 'Homo sapiens' })],
    })
    refreshMetadata.mockResolvedValue({ ...dataset, name: 'refreshed' })
    const { replaceDataset } = renderTab()
    expect(await screen.findByText("Values not recorded yet — refresh this dataset's metadata.")).toBeTruthy()
    expect(await heading()).toBe('Organism')
    expect(screen.getByText('Homo sapiens', { selector: 'code' })).toBeTruthy()
    expect(item('disease').textContent).toContain('values not recorded')
    fireEvent.click(item('disease'))
    expect(await heading()).toBe('Organism')
    fireEvent.click(screen.getByRole('button', { name: /Refresh metadata/ }))
    await waitFor(() => expect(replaceDataset).toHaveBeenCalled())
  })

  it('points to the Fields tab when no field has values', async () => {
    vm.getValueMap.mockResolvedValue({ recorded: true, fields: [] })
    const { onOpen } = renderTab()
    expect(await screen.findByText(/No field has values to map\./)).toBeTruthy()
    fireEvent.click(screen.getByText('Choose what each field reads from on the Field mapping tab.'))
    expect(onOpen).toHaveBeenCalledWith('fields')
  })

  it('suggests for every field, then reloads the map and history', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab()
    expect(await heading()).toBe('Disease')
    await waitFor(() => expect(vm.listMapHistory).toHaveBeenCalledWith('alpha'))
    await suggestAllFields()
    await waitFor(() => expect(vm.getValueMap).toHaveBeenCalledTimes(2))
    expect(vm.runSuggestions).toHaveBeenCalledWith('alpha', null, undefined)
    await waitFor(() => expect(vm.listMapHistory).toHaveBeenCalledTimes(2))
  })

  it('confirms a field, then reloads the map and history', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab()
    expect(await heading()).toBe('Disease')
    fireEvent.click(screen.getByRole('button', { name: 'Confirm 3 suggestions' }))
    await waitFor(() => expect(vm.getValueMap).toHaveBeenCalledTimes(2))
    expect(vm.confirmSuggestions).toHaveBeenCalledWith('alpha', 'disease', null, undefined)
    await waitFor(() => expect(vm.listMapHistory).toHaveBeenCalledTimes(2))
  })

  it("on a draft, reads the draft's values and suggests and confirms against them", async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab('', undefined, undefined, [], undefined, 'draft')
    expect(await heading()).toBe('Disease')
    expect(vm.getValueMap).toHaveBeenCalledWith('alpha', 'draft')
    await suggestAllFields()
    await waitFor(() => expect(vm.runSuggestions).toHaveBeenCalledWith('alpha', null, 'draft'))
    await waitFor(() => expect(vm.getValueMap).toHaveBeenCalledTimes(2))
    fireEvent.click(screen.getByRole('button', { name: 'Suggest' }))
    await waitFor(() => expect(vm.runSuggestions).toHaveBeenCalledWith('alpha', 'disease', 'draft'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm 3 suggestions' }).hasAttribute('disabled')).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm 3 suggestions' }))
    await waitFor(() => expect(vm.confirmSuggestions).toHaveBeenCalledWith('alpha', 'disease', null, 'draft'))
  })

  it('keeps the field list to fields, with no instruction bar above', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab()
    expect(await heading()).toBe('Disease')
    const list = screen.getByText('Fields with values').closest('.ant-card') as HTMLElement
    expect(within(list).queryByRole('button', { name: /Suggest/ })).toBeNull()
    expect(screen.queryByText(/Map each field's values to ontology terms/)).toBeNull()
  })

  it("names the shown field in the Suggest menu", async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab()
    expect(await heading()).toBe('Disease')
    fireEvent.click(screen.getByRole('button', { name: 'More suggest options' }))
    expect(await screen.findByText('Suggest for Disease')).toBeTruthy()
  })

  it('tags the values with their version only when there is more than one', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab()
    expect(await heading()).toBe('Disease')
    expect(vm.getValueMap).toHaveBeenCalledWith('alpha', undefined)
    expect(screen.queryByText(/Values from version/)).toBeNull()
    cleanup()
    renderTab('', undefined, undefined, [], undefined, 'draft', 2)
    expect(await heading()).toBe('Disease')
    expect(screen.getByTestId('ontology-pane-header').textContent).toContain('Values from version 2')
    expect(screen.queryByText(/Ontology mappings are shared|this draft|live store/)).toBeNull()
  })

  it('starts restore at the shown field, after switching fields too', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab()
    expect(await heading()).toBe('Disease')
    fireEvent.click(item('cancer_type'))
    expect(await heading()).toBe('Cancer type')
    fireEvent.click(screen.getByRole('button', { name: 'Restore map as of…' }))
    const modal = (await screen.findByText('Restore map', { selector: '.ant-modal-title' })).closest('.ant-modal') as HTMLElement
    expect(within(modal).getByTitle('Cancer type')).toBeTruthy()
  })

  it('lets only the newest load land', async () => {
    let resolveFirst: (m: ValueMap) => void = () => {}
    vm.getValueMap
      .mockImplementationOnce(() => new Promise<ValueMap>((r) => { resolveFirst = r }))
      .mockResolvedValue({ recorded: true, fields: [tissue] })
    const { rerender } = renderTab()
    rerender({ ...dataset })
    expect(await heading()).toBe('Tissue')
    await act(async () => resolveFirst(crcMap))
    expect(await heading()).toBe('Tissue')
    // The older map listed Disease as bound; the newer one has it unbound.
    expect(item('disease').textContent).toContain('—')
  })

  it('lists a field reading from an unusable column under No values, with its reason', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab('', vi.fn(), vi.fn(), [
      { field: 'organism', state: 'column', column: 'gone', constant: null, values: null, problem: 'missing' },
      { field: 'is_primary', state: 'none', column: null, constant: null, values: null, problem: null },
    ])
    await waitFor(() => expect(item('organism').textContent).toContain('column missing'))
    expect(item('organism').textContent).not.toContain('—')
    expect(item('is_primary').textContent).toContain('—')
    const noValues = screen.getByText('No values')
    expect(noValues.compareDocumentPosition(item('organism')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('links the ontology release to Reference data, with its full name on hover', async () => {
    getReference.mockResolvedValue({ sources: [{ kind: 'ontology', name: 'MONDO', full_name: 'Mondo Disease Ontology', publisher: 'OBO Foundry' }], fields: [] })
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab()
    expect(await heading()).toBe('Disease')
    const link = screen.getByRole('link', { name: 'MONDO v2026-05-05' })
    expect(link.getAttribute('href')).toBe('/admin/reference-data?source=MONDO')
    fireEvent.mouseEnter(link)
    expect(await screen.findByText(/Mondo Disease Ontology/)).toBeTruthy()
  })

  it('states the value count once', async () => {
    vm.getValueMap.mockResolvedValue(crcMap)
    renderTab()
    expect(await heading()).toBe('Disease')
    expect(screen.getAllByText(/3 values/)).toHaveLength(1)
    expect(screen.getByText(/MONDO v2026-05-05/)).toBeTruthy()
  })

  it('says when the map fails to load', async () => {
    vm.getValueMap.mockImplementation(async () => { throw new Error('Request failed (500)') })
    renderTab()
    expect(await screen.findByText('Value map: Request failed (500)')).toBeTruthy()
  })
})
