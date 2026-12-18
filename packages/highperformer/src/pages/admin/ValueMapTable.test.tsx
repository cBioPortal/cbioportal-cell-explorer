import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import ValueMapTable from './ValueMapTable'
import type { FieldMap, MapEntry, ValueRow } from './types'

const api = vi.hoisted(() => ({
  setValues: vi.fn(),
  confirmSuggestions: vi.fn(),
  runSuggestions: vi.fn(),
  valueHistory: vi.fn(),
  searchTerms: vi.fn(),
}))
vi.mock('./valueMapApi', () => api)

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const batch = { batch_id: 'b1', applied: 1, skipped: [] }
beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  api.setValues.mockResolvedValue(batch)
  api.confirmSuggestions.mockResolvedValue(batch)
  api.runSuggestions.mockResolvedValue(batch)
  api.valueHistory.mockResolvedValue([])
  api.searchTerms.mockResolvedValue([])
})

const entry = (target: string, label: string | null, x: Partial<MapEntry> = {}): MapEntry => ({
  target, label, status: 'suggested', source: 'term_match', release: 'MONDO v2026-05-05', flag: null, replaced_by: null,
  updated_by: 'system', updated_at: '2026-12-15T10:00:00Z', ...x,
})
const row = (value: string, cells: number | null, e: MapEntry | null = null): ValueRow => ({ value, cells, entry: e })

const counts = (values: ValueRow[]) => ({
  mapped: values.filter((v) => v.entry?.status === 'confirmed').length,
  suggested: values.filter((v) => v.entry?.status === 'suggested').length,
  unmapped: values.filter((v) => !v.entry).length,
  flagged: values.filter((v) => v.entry?.flag).length,
})

const fieldMap = (field: string, values: ValueRow[], x: Partial<FieldMap> = {}): FieldMap => ({
  field, column: field, constant: null, ontologies: [], release: null, placeholders: ['unknown'],
  values, orphaned: [], counts: counts(values), ...x,
})

// The CRC atlas: medical_condition feeds Disease, all three values suggested.
const disease = fieldMap('disease', [
  row('colorectal cancer', 2_900_000, entry('MONDO:0005575', 'colorectal cancer')),
  row('colorectal polyp', 200_000, entry('MONDO:0021392', 'polyp of large intestine')),
  row('healthy', 1_200_000, entry('PATO:0000461', 'normal', { source: 'placeholder' })),
], { column: 'medical_condition', ontologies: ['MONDO', 'PATO'] })

const cancerType = fieldMap('cancer_type', [
  row('COAD', 2_100_000, entry('COAD', 'Colon Adenocarcinoma', { status: 'confirmed', source: null, updated_by: 'admin@x' })),
  row('READ', 800_000, entry('READ', 'Rectal Adenocarcinoma', { status: 'confirmed', source: null })),
  row('COAD polyp', 150_000),
  row('READ polyp', 50_000),
  row('normal', 1_200_000, entry('na', null, { source: 'placeholder', release: null })),
], { ontologies: ['OncoTree'], placeholders: ['unknown', 'na'] })

function renderTable(map: FieldMap, onChanged = vi.fn(async () => {})) {
  render(<ValueMapTable slug="crc" map={map} label="Cancer type" onChanged={onChanged} />)
  return onChanged
}

const valueRow = (value: string) => {
  const tr = document.querySelector<HTMLElement>(`tr[data-row-key="${value}"]`)
  if (!tr) throw new Error(`no row for ${value}`)
  return tr
}

describe('ValueMapTable', () => {
  it('lists each value with its cells, target and status', () => {
    renderTable(disease)
    expect(screen.getByText('3 values · 4.3M cells')).toBeTruthy()
    const r = valueRow('colorectal polyp')
    expect(within(r).getByText('200K')).toBeTruthy()
    expect(within(r).getByText('MONDO:0021392', { selector: 'code' })).toBeTruthy()
    expect(within(r).getByText('polyp of large intestine')).toBeTruthy()
    expect(within(r).getByText('suggested', { selector: '.ant-tag' }).className).toContain('blue')
    expect(within(r).getByText('name match')).toBeTruthy()
    expect(within(valueRow('healthy')).getByText('placeholder')).toBeTruthy()
  })

  it('says a suggestion came from the IDs column, and where that is set', async () => {
    renderTable({ ...disease, values: [row('colorectal polyp', 200_000, entry('MONDO:0021392', 'polyp of large intestine', { source: 'file_ids' }))] })
    const label = within(valueRow('colorectal polyp')).getByText('from IDs column')
    fireEvent.mouseEnter(label)
    expect(await screen.findByText('Taken from the IDs column set on the Field mapping tab.')).toBeTruthy()
  })

  it('shows confirmed and unmapped values', () => {
    renderTable(cancerType)
    expect(within(valueRow('COAD')).getByText('confirmed', { selector: '.ant-tag' }).className).toContain('green')
    expect(within(valueRow('COAD polyp')).getByText('unmapped', { selector: '.ant-tag' })).toBeTruthy()
    expect(within(valueRow('normal')).getByText('na').closest('i')).toBeTruthy()
  })

  it('confirms every suggestion, then reloads', async () => {
    const onChanged = renderTable(disease)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm 3 suggestions' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.confirmSuggestions).toHaveBeenCalledWith('crc', 'disease', null, undefined)
  })

  it('names the placeholders it would confirm', () => {
    renderTable(fieldMap('cell_type', [
      row('T cell', 250_000, entry('CL:0000084', 'T cell', { source: 'file_ids' })),
      row('B cell', 19_000, entry('CL:0000236', 'B cell', { source: 'file_ids' })),
      row('unknown', 4, entry('unknown', null, { source: 'placeholder', release: null })),
    ], { ontologies: ['CL'] }))
    expect(screen.getByRole('button', { name: 'Confirm 2 terms + 1 placeholder' })).toBeTruthy()
  })

  it('says when every suggestion is a placeholder', () => {
    renderTable(fieldMap('cell_type', [
      row('unknown', 4, entry('unknown', null, { source: 'placeholder', release: null })),
      row('unassigned', 9, entry('unknown', null, { source: 'placeholder', release: null })),
    ], { ontologies: ['CL'] }))
    expect(screen.getByRole('button', { name: 'Confirm 2 placeholders' })).toBeTruthy()
  })

  it('disables Confirm with no suggestions', () => {
    renderTable(fieldMap('disease', [row('healthy', 5)]))
    expect((screen.getByRole('button', { name: 'Confirm 0 suggestions' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('says when confirming skipped a suggestion', async () => {
    api.confirmSuggestions.mockResolvedValue({ batch_id: 'b1', applied: 2, skipped: [{ field: 'disease', value: 'healthy', reason: 'no longer allowed' }] })
    renderTable(disease)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm 3 suggestions' }))
    expect(await screen.findByText('Skipped healthy: no longer allowed')).toBeTruthy()
  })

  it('suggests targets for this field', async () => {
    const onChanged = renderTable(cancerType)
    fireEvent.click(screen.getByRole('button', { name: 'Suggest' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.runSuggestions).toHaveBeenCalledWith('crc', 'cancer_type', undefined)
  })

  it('suggests for every field from the Suggest menu, then reloads', async () => {
    const onChanged = renderTable(cancerType)
    fireEvent.click(screen.getByRole('button', { name: 'More suggest options' }))
    fireEvent.click(await screen.findByText('Suggest for all fields'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.runSuggestions).toHaveBeenCalledWith('crc', null, undefined)
  })

  it('saves a picked target as confirmed, then reloads', async () => {
    const onChanged = renderTable(cancerType)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'COAD polyp maps to' }))
    fireEvent.click(await screen.findByText('na', { selector: '.ant-select-item-option-content *, .ant-select-item-option-content' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.setValues).toHaveBeenCalledWith('crc', 'cancer_type', [{ value: 'COAD polyp', target: 'na', status: 'confirmed' }])
  })

  it('confirms a suggestion by picking its target again', async () => {
    const onChanged = renderTable(cancerType)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'normal maps to' }))
    fireEvent.click(await screen.findByText('na', { selector: '.ant-select-item-option-content *, .ant-select-item-option-content' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.setValues).toHaveBeenCalledWith('crc', 'cancer_type', [{ value: 'normal', target: 'na', status: 'confirmed' }])
  })

  it('confirms one suggestion from its row', async () => {
    const onChanged = renderTable(disease)
    expect(within(valueRow('healthy')).getByRole('button', { name: 'Confirm' })).toBeTruthy()
    fireEvent.click(within(valueRow('healthy')).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.confirmSuggestions).toHaveBeenCalledWith('crc', 'disease', ['healthy'], undefined)
  })

  it('offers no row confirm on confirmed or unmapped values', () => {
    renderTable(cancerType)
    expect(within(valueRow('COAD')).queryByRole('button', { name: 'Confirm' })).toBeNull()
    expect(within(valueRow('COAD polyp')).queryByRole('button', { name: 'Confirm' })).toBeNull()
  })

  it("closes a value's history when it is cleared", async () => {
    const onChanged = renderTable(cancerType)
    fireEvent.click(within(valueRow('READ')).getByRole('button', { name: 'History' }))
    expect(await screen.findByText('No changes yet.')).toBeTruthy()
    fireEvent.click(within(valueRow('READ')).getByRole('button', { name: 'Clear' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    // antd keeps a collapsed row in the DOM, hidden.
    await waitFor(() => expect(screen.getByText('No changes yet.').closest('tr')!.style.display).toBe('none'))
  })

  it("shows the server's message when a save is refused", async () => {
    api.setValues.mockImplementation(async () => { throw new Error("'na' is not allowed for cancer_type (value 'COAD polyp') (ref abc)") })
    const onChanged = renderTable(cancerType)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'COAD polyp maps to' }))
    fireEvent.click(await screen.findByText('na', { selector: '.ant-select-item-option-content *, .ant-select-item-option-content' }))
    expect(await screen.findByText("'na' is not allowed for cancer_type (value 'COAD polyp') (ref abc)")).toBeTruthy()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('clears a value', async () => {
    const onChanged = renderTable(cancerType)
    fireEvent.click(within(valueRow('READ')).getByRole('button', { name: 'Clear' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.setValues).toHaveBeenCalledWith('crc', 'cancer_type', [{ value: 'READ', target: null, status: 'confirmed' }])
    expect(within(valueRow('COAD polyp')).queryByRole('button', { name: 'Clear' })).toBeNull()
  })

  it('flags a deprecated target and offers its replacement', async () => {
    const flagged = fieldMap('disease', [
      row('crc', 10, entry('MONDO:0000001', 'old term', { status: 'confirmed', flag: 'deprecated', replaced_by: 'MONDO:0005575' })),
      row('polyp', 5, entry('MONDO:0021392', 'polyp', { status: 'confirmed', flag: 'older_release' })),
    ])
    const onChanged = renderTable(flagged)
    expect(within(valueRow('crc')).getByText('deprecated', { selector: '.ant-tag' }).className).toContain('orange')
    expect(within(valueRow('polyp')).getByText('older release', { selector: '.ant-tag' })).toBeTruthy()
    fireEvent.click(within(valueRow('crc')).getByText('use MONDO:0005575'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.setValues).toHaveBeenCalledWith('crc', 'disease', [{ value: 'crc', target: 'MONDO:0005575', status: 'confirmed' }])
  })

  it('lists orphaned entries below, each with Clear', async () => {
    const onChanged = renderTable(fieldMap('disease', [row('healthy', 5)], {
      orphaned: [row('colon cancer', null, entry('MONDO:0005575', 'colorectal cancer', { status: 'confirmed' }))],
    }))
    const orphaned = screen.getByTestId('orphaned-disease')
    expect(within(orphaned).getByText('colon cancer')).toBeTruthy()
    fireEvent.click(within(orphaned).getByRole('button', { name: 'Clear' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.setValues).toHaveBeenCalledWith('crc', 'disease', [{ value: 'colon cancer', target: null, status: 'confirmed' }])
  })

  it("expands a value's history", async () => {
    api.valueHistory.mockResolvedValue([{
      batch_id: 'b1', field: 'cancer_type', value: 'COAD', old_target: 'READ', old_status: 'suggested',
      new_target: 'COAD', new_status: 'confirmed', action: 'set', actor: 'admin@x', at: '2026-12-15T10:40:00Z',
    }])
    renderTable(cancerType)
    fireEvent.click(within(valueRow('COAD')).getByRole('button', { name: 'History' }))
    await waitFor(() => expect(api.valueHistory).toHaveBeenCalledWith('crc', 'cancer_type', 'COAD'))
    expect(await screen.findByText(/admin@x · set/)).toBeTruthy()
  })

  it('shows leading and trailing spaces in values', () => {
    renderTable(fieldMap('cell_type', [row('T', 1), row('T ', 1), row(' T', 1), row('', 1)]))
    expect(within(valueRow('T')).getByText('T', { selector: 'td' })).toBeTruthy()
    expect(within(valueRow('T ')).getByText('T␣', { selector: 'code' })).toBeTruthy()
    expect(within(valueRow(' T')).getByText('␣T', { selector: 'code' })).toBeTruthy()
    expect(within(valueRow('')).getByText('(empty)')).toBeTruthy()
  })

  it('shows spaces in orphaned values too', () => {
    renderTable(fieldMap('disease', [row('healthy', 5)], {
      orphaned: [row('colon cancer ', null, entry('MONDO:0005575', 'colorectal cancer', { status: 'confirmed' }))],
    }))
    expect(within(screen.getByTestId('orphaned-disease')).getByText('colon cancer␣', { selector: 'code' })).toBeTruthy()
  })

  it('counts and confirms only suggestions for current values, not orphaned ones', async () => {
    const onChanged = renderTable(fieldMap('disease', [row('healthy', 5, entry('PATO:0000461', 'normal'))], {
      orphaned: [row('colon cancer', null, entry('MONDO:0005575', 'colorectal cancer'))],
    }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm 1 suggestion' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.confirmSuggestions).toHaveBeenCalledWith('crc', 'disease', null, undefined)
  })

  it('filters values by status', () => {
    renderTable(cancerType)
    const shown = () => Array.from(document.querySelectorAll<HTMLElement>('tr[data-row-key]')).map((tr) => tr.dataset.rowKey)
    fireEvent.click(screen.getByText('Unmapped 2'))
    expect(shown()).toEqual(['COAD polyp', 'READ polyp'])
    fireEvent.click(screen.getByText('Mapped 2'))
    expect(shown()).toEqual(['COAD', 'READ'])
    fireEvent.click(screen.getByText('Suggested 1'))
    expect(shown()).toEqual(['normal'])
    fireEvent.click(screen.getByText('All 5'))
    expect(shown()).toHaveLength(5)
  })

  it('shows Flagged only when something is flagged', () => {
    renderTable(cancerType)
    expect(screen.queryByText(/^Flagged/)).toBeNull()
    cleanup()
    renderTable(fieldMap('disease', [
      row('crc', 10, entry('MONDO:0000001', 'old term', { status: 'confirmed', flag: 'deprecated' })),
      row('polyp', 5, entry('MONDO:0021392', 'polyp', { status: 'confirmed' })),
    ]))
    fireEvent.click(screen.getByText('Flagged 1'))
    expect(document.querySelector('tr[data-row-key="crc"]')).toBeTruthy()
    expect(document.querySelector('tr[data-row-key="polyp"]')).toBeNull()
  })

  it('says when a filter leaves nothing', () => {
    renderTable(disease)
    fireEvent.click(screen.getByText('Unmapped 0'))
    expect(screen.getByText('No unmapped values')).toBeTruthy()
  })

  it('keeps status and actions in separate columns', () => {
    renderTable(cancerType)
    const cell = (value: string, i: number) => valueRow(value).querySelectorAll('td')[i] as HTMLElement
    const status = 3, actions = 4
    expect(within(cell('normal', status)).queryAllByRole('button')).toHaveLength(0)
    for (const name of ['Confirm', 'History', 'Clear']) expect(within(cell('normal', actions)).getByRole('button', { name })).toBeTruthy()
    expect(within(cell('COAD polyp', actions)).queryAllByRole('button')).toHaveLength(0)
  })

  it('row actions are icons in fixed slots, each with a tooltip', async () => {
    renderTable(cancerType)
    const actions = (value: string) => valueRow(value).querySelectorAll('td')[4] as HTMLElement
    const slots = (value: string) => Array.from(actions(value).querySelectorAll('[data-slot]')).map((el) => el.getAttribute('data-slot'))
    // A suggestion has all three; a confirmed row keeps Confirm's slot empty, so History and Clear line up.
    expect(slots('normal')).toEqual(['confirm', 'history', 'clear'])
    expect(slots('COAD')).toEqual(['confirm', 'history', 'clear'])
    expect(within(actions('COAD')).queryByRole('button', { name: 'Confirm' })).toBeNull()
    for (const name of ['Confirm', 'History', 'Clear']) expect(within(actions('normal')).getByRole('button', { name }).textContent).toBe('')
    fireEvent.mouseEnter(within(actions('normal')).getByRole('button', { name: 'Confirm' }))
    expect((await screen.findByRole('tooltip')).textContent).toBe('Confirm')
    const history = within(actions('COAD')).getByRole('button', { name: 'History' })
    expect(history.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(history)
    expect(within(actions('COAD')).getByRole('button', { name: 'History' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('goes back to the first page when the filter changes', () => {
    const many = Array.from({ length: 120 }, (_, i) => row(`v${i}`, 1, i % 2 ? entry('CL:1', 'x', { status: 'confirmed' }) : null))
    renderTable(fieldMap('cell_type', many))
    fireEvent.click(screen.getByTitle('2'))
    expect(screen.getByText('v50', { selector: 'td' })).toBeTruthy()
    fireEvent.click(screen.getByText('Unmapped 60'))
    expect(screen.getByText('v0', { selector: 'td' })).toBeTruthy()
  })

  it('shows 50 values a page', () => {
    const many = Array.from({ length: 60 }, (_, i) => row(`v${i}`, 1))
    renderTable(fieldMap('cell_type', many))
    expect(screen.getAllByText(/^v\d+$/, { selector: 'td' })).toHaveLength(50)
  })
})
