import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import FieldsList from './FieldsList'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminField } from './types'

const result = vi.hoisted(() => ({
  impl: (() => Promise.resolve(undefined)) as () => Promise<unknown>,
}))
const calls = vi.hoisted(() => ({ createField: vi.fn(), updateField: vi.fn() }))
vi.mock('./fieldsApi', () => ({
  createField: (...args: unknown[]) => { calls.createField(...args); return result.impl() },
  updateField: (...args: unknown[]) => { calls.updateField(...args); return result.impl() },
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
  result.impl = () => Promise.resolve(undefined)
  Object.values(calls).forEach((m) => m.mockReset())
})

const field = (key: string, label: string, extra: Partial<AdminField> = {}): AdminField => ({
  key, label, kind: 'schema', canonical: key, suggested: [], ontologies: [], release: null, has_terms: false, placeholders: [], description: null, filter: null, ...extra,
})
const SCHEMA: AdminField[] = [
  field('tissue', 'Tissue', { suggested: ['organ', 'tissue_type'], filter: { order: 10, enabled: true } }),
  field('cell_type', 'Cell type', { filter: { order: 20, enabled: true } }),
  field('disease', 'Disease', { filter: { order: 30, enabled: true } }),
  field('assay', 'Assay', { filter: { order: 40, enabled: true } }),
  field('organism', 'Organism'),
  field('cancer_type', 'Cancer type'),
  field('sex', 'Sex'),
  field('development_stage', 'Development stage'),
  field('is_primary', 'Is primary data', { canonical: 'is_primary_data' }),
]
const CUSTOM = field('tumor_grade', 'Tumor grade', { kind: 'custom', canonical: 'grade', suggested: ['g'] })

function renderPage(fields: AdminField[] = [...SCHEMA, CUSTOM]) {
  const reload = vi.fn(async () => {})
  const value = {
    status: 'ready', datasets: [], collections: [], datasources: [], filters: [], fields,
    reload, replaceDataset: () => {}, saving: new Set<string>(), setSaving: () => {},
  } as unknown as AdminData
  render(
    <AdminDataContext.Provider value={value}>
      <FieldsList />
    </AdminDataContext.Provider>,
  )
  return { reload }
}

const dialog = async (title: string) =>
  (await screen.findByText(title, { selector: '.ant-modal-title' })).closest('.ant-modal') as HTMLElement
const modalTitle = (title: string) => screen.queryByText(title, { selector: '.ant-modal-title' })
const rowOf = (label: string) => screen.getByText(label, { selector: '[data-label]' }).closest('tr')!

describe('FieldsList', () => {
  it('explains Kind, Canonical column and Suggested names on their header help icons', async () => {
    renderPage()
    fireEvent.mouseEnter(screen.getByRole('img', { name: 'About Canonical column' }))
    expect(await screen.findByText(/A dataset column with exactly this name is assigned to the field automatically/)).toBeTruthy()
    fireEvent.mouseEnter(screen.getByRole('img', { name: 'About Suggested names' }))
    expect(await screen.findByText(/never assigned automatically/)).toBeTruthy()
    fireEvent.mouseEnter(screen.getByRole('img', { name: 'About Kind' }))
    expect(await screen.findByText(/Built-in fields come with Cell Explorer/)).toBeTruthy()
  })

  it('lists built-in and custom fields with kind tags, and no filter column', () => {
    renderPage()
    expect(screen.getAllByRole('row')).toHaveLength(1 + 10)
    const tissue = rowOf('Tissue')
    expect(within(tissue).getByText('built-in')).toBeTruthy()
    expect(within(tissue).getByText('tissue', { selector: 'code' })).toBeTruthy()
    expect(within(tissue).getByText('organ')).toBeTruthy()
    expect(screen.queryByText(/filter #/)).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'In filter bar' })).toBeNull()
    const grade = rowOf('Tumor grade')
    expect(within(grade).getByText('custom')).toBeTruthy()
    expect(within(rowOf('Is primary data')).getByText('is_primary_data')).toBeTruthy()
  })

  it('shows ontologies and release for schema fields, a dash otherwise', () => {
    renderPage([
      field('cell_type', 'Cell type', { ontologies: ['CL'], release: 'CL v2026-03-26' }),
      field('sex', 'Sex'),
      CUSTOM,
    ])
    expect(screen.getByRole('columnheader', { name: 'Ontology' })).toBeTruthy()
    const cell = rowOf('Cell type')
    expect(within(cell).getByText('CL')).toBeTruthy()
    expect(within(cell).getByText('CL v2026-03-26')).toBeTruthy()
    for (const label of ['Sex', 'Tumor grade']) {
      const cells = within(rowOf(label)).getAllByRole('cell')
      expect(cells[4].textContent).toBe('—')
    }
  })

  it('create modal posts key, label, canonical and suggested', async () => {
    const { reload } = renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Add custom field/ }))
    const editor = await dialog('Add custom field')
    fireEvent.change(within(editor).getByLabelText('Label'), { target: { value: 'Tumor stage' } })
    await waitFor(() => expect((within(editor).getByLabelText('Key') as HTMLInputElement).value).toBe('tumor_stage'))
    fireEvent.change(within(editor).getByLabelText('Canonical column'), { target: { value: 'stage' } })
    const suggested = within(editor).getByLabelText('Suggested names')
    fireEvent.change(suggested, { target: { value: 'st' } })
    fireEvent.keyDown(suggested, { key: 'Enter', code: 'Enter', keyCode: 13 })
    fireEvent.click(within(editor).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(calls.createField).toHaveBeenCalledWith({
      key: 'tumor_stage', label: 'Tumor stage', canonical: 'stage', suggested: ['st'],
    })
  })

  it('refuses reserved and duplicate keys without calling the server', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Add custom field/ }))
    const editor = await dialog('Add custom field')
    fireEvent.change(within(editor).getByLabelText('Label'), { target: { value: 'X' } })
    fireEvent.change(within(editor).getByLabelText('Key'), { target: { value: 'tissue' } })
    fireEvent.change(within(editor).getByLabelText('Canonical column'), { target: { value: 'x' } })
    fireEvent.click(within(editor).getByRole('button', { name: 'Add' }))
    expect(await within(editor).findByText('tissue is already used')).toBeTruthy()
    expect(calls.createField).not.toHaveBeenCalled()
  })

  it('shows a server 409/422 detail and keeps the modal open', async () => {
    result.impl = () => Promise.reject(new Error('organ is already a name of Tissue'))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Add custom field/ }))
    const editor = await dialog('Add custom field')
    fireEvent.change(within(editor).getByLabelText('Label'), { target: { value: 'Organ' } })
    fireEvent.change(within(editor).getByLabelText('Canonical column'), { target: { value: 'organ' } })
    fireEvent.click(within(editor).getByRole('button', { name: 'Add' }))
    expect(await screen.findByText('organ is already a name of Tissue')).toBeTruthy()
    expect(modalTitle('Add custom field')).toBeTruthy()
  })

  it('edit has no create-only fields and sends only the changes', async () => {
    const { reload } = renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Tumor grade' }))
    const editor = await dialog('Edit Tumor grade')
    expect((within(editor).getByLabelText('Key') as HTMLInputElement).disabled).toBe(true)
    fireEvent.change(within(editor).getByLabelText('Label'), { target: { value: 'Grade' } })
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(calls.updateField).toHaveBeenCalledWith('tumor_grade', { label: 'Grade' })
    expect(modalTitle('Change canonical column?')).toBeNull()
  })

  it('changing the canonical column asks first', async () => {
    const { reload } = renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Tissue' }))
    const editor = await dialog('Edit Tissue')
    fireEvent.change(within(editor).getByLabelText('Canonical column'), { target: { value: 'organ_name' } })
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }))
    const confirm = await dialog('Change canonical column?')
    expect(within(confirm).getByText(/Auto will use/).textContent).toBe(
      'Auto will use organ_name instead of tissue for every dataset.',
    )
    expect(calls.updateField).not.toHaveBeenCalled()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Change' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(calls.updateField).toHaveBeenCalledWith('tissue', { canonical: 'organ_name' })
  })
})
