import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import FiltersSettings from './FiltersSettings'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, AdminFilter, ObsColumn } from './types'

// Results come from a plain function: a vi.fn() wrapping a rejected promise leaves a derived rejection unhandled.
const result = vi.hoisted(() => ({
  impl: (() => Promise.resolve(undefined)) as () => Promise<unknown>,
}))
const calls = vi.hoisted(() => ({ addFilter: vi.fn(), updateFilter: vi.fn(), reorderFilters: vi.fn() }))
vi.mock('./filtersApi', () => ({
  addFilter: (...args: unknown[]) => { calls.addFilter(...args); return result.impl() },
  updateFilter: (...args: unknown[]) => { calls.updateFilter(...args); return result.impl() },
  reorderFilters: (...args: unknown[]) => { calls.reorderFilters(...args); return result.impl() },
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

const filter = (key: string, label: string, order: number, extra: Partial<AdminFilter> = {}): AdminFilter => ({
  key, label, order, canonical: key, suggested: [], enabled: true, ...extra,
})
const FOUR = [
  filter('tissue', 'Tissue', 10, { suggested: ['organ', 'tissue_type'] }),
  filter('cell_type', 'Cell type', 20),
  filter('disease', 'Disease', 30),
  filter('assay', 'Assay', 40),
]

const col = (name: string, facet: string | null = null): ObsColumn => ({ name, dtype: 'categorical', values: ['x'], facet })
const dataset = (slug: string, columns: ObsColumn[] | null): AdminDataset => ({
  id: slug, slug, name: slug, facet_columns: {},
  metadata: columns == null ? null : { obs_columns: columns, fetched_at: '2026-12-01T00:00:00Z' },
} as unknown as AdminDataset)
// only_disease is fed by Disease alone; both is fed by Tissue and Disease; never is unknown.
const DATASETS = [
  dataset('only_disease', [col('disease', 'disease')]),
  dataset('both', [col('tissue', 'tissue'), col('disease', 'disease')]),
  dataset('never', null),
]

function renderPage(filters: AdminFilter[] = FOUR, reload: () => Promise<void> = async () => {}) {
  const reloadSpy = vi.fn(reload)
  const value = {
    status: 'ready', datasets: DATASETS, collections: [], datasources: [],
    facets: filters.filter((f) => f.enabled).map(({ enabled: _e, ...f }) => f),
    filters, reload: reloadSpy, replaceDataset: () => {}, saving: new Set<string>(), setSaving: () => {},
  } as unknown as AdminData
  render(
    <AdminDataContext.Provider value={value}>
      <FiltersSettings />
    </AdminDataContext.Provider>,
  )
  return { reload: reloadSpy }
}

// Find modals by title: antd's test ids give every open modal the same accessible name.
const dialog = async (title: string) =>
  (await screen.findByText(title, { selector: '.ant-modal-title' })).closest('.ant-modal') as HTMLElement
const modalTitle = (title: string) => screen.queryByText(title, { selector: '.ant-modal-title' })
const labelsInOrder = () =>
  screen.getAllByRole('row').slice(1).map((r) => r.querySelector('[data-label]')?.textContent)

describe('FiltersSettings', () => {
  it('lists the four in order', () => {
    renderPage()
    expect(screen.getByText('Main filters')).toBeTruthy()
    expect(labelsInOrder()).toEqual(['Tissue', 'Cell type', 'Disease', 'Assay'])
    const tissue = screen.getAllByRole('row')[1]
    expect(within(tissue).getByText('tissue', { selector: 'code' })).toBeTruthy()
    expect(within(tissue).getByText('organ')).toBeTruthy()
    expect(within(tissue).getByText('tissue_type')).toBeTruthy()
  })

  it('reorder sends new key order', async () => {
    const { reload } = renderPage()
    expect(screen.getByRole('button', { name: 'Move Tissue up' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'Move Assay down' }).hasAttribute('disabled')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Move Cell type up' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(calls.reorderFilters).toHaveBeenCalledWith(['cell_type', 'tissue', 'disease', 'assay'])
  })

  it('switch off shows the confirmation with the datasets left without a main filter', async () => {
    const { reload } = renderPage()
    fireEvent.click(screen.getByRole('switch', { name: 'Disease on' }))
    const confirm = await dialog('Turn off Disease?')
    expect(within(confirm).getByText(
      'Disease disappears from the homepage and Fields pages. Datasets keep their mappings; turning it back on restores them.',
    )).toBeTruthy()
    expect(within(confirm).getByText('1 dataset would have no main filter and move to Unannotated on the homepage.')).toBeTruthy()
    expect(calls.updateFilter).not.toHaveBeenCalled()
    expect(within(confirm).getByRole('button', { name: 'Turn off' }).classList.contains('ant-btn-dangerous')).toBe(true)
    fireEvent.click(within(confirm).getByRole('button', { name: 'Turn off' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(calls.updateFilter).toHaveBeenCalledWith('disease', { enabled: false })
  })

  it('switch off leaves out the count when every dataset keeps a main filter', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('switch', { name: 'Tissue on' }))
    const confirm = await dialog('Turn off Tissue?')
    expect(within(confirm).queryByText(/would have no main filter/)).toBeNull()
  })

  it('cancelling the turn-off sends nothing', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('switch', { name: 'Disease on' }))
    fireEvent.click(within(await dialog('Turn off Disease?')).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(modalTitle('Turn off Disease?')).toBeNull())
    expect(calls.updateFilter).not.toHaveBeenCalled()
  })

  it('switch on saves immediately', async () => {
    const { reload } = renderPage([...FOUR.slice(0, 3), filter('assay', 'Assay', 40, { enabled: false })])
    fireEvent.click(screen.getByRole('switch', { name: 'Assay on' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(calls.updateFilter).toHaveBeenCalledWith('assay', { enabled: true })
  })

  it('last enabled filter cannot be switched off', async () => {
    renderPage([filter('tissue', 'Tissue', 10), filter('assay', 'Assay', 20, { enabled: false })])
    const sw = screen.getByRole('switch', { name: 'Tissue on' })
    expect(sw.hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('switch', { name: 'Assay on' }).hasAttribute('disabled')).toBe(false)
    fireEvent.mouseEnter(sw.parentElement!)
    expect(await screen.findByText('At least one filter must stay on')).toBeTruthy()
  })

  it('canonical change confirmation', async () => {
    const { reload } = renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Tissue' }))
    const editor = await dialog('Edit Tissue')
    expect(within(editor).getByLabelText('Key').hasAttribute('disabled')).toBe(true)
    fireEvent.change(within(editor).getByLabelText('Canonical column'), { target: { value: 'organ_name' } })
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }))
    const confirm = await dialog('Change canonical column?')
    expect(within(confirm).getByText(/Auto will use/).textContent).toBe(
      'Auto will use organ_name instead of tissue for every dataset.',
    )
    expect(calls.updateFilter).not.toHaveBeenCalled()
    // Not destructive: a neutral primary button, unlike turn-off.
    expect(within(confirm).getByRole('button', { name: 'Change' }).classList.contains('ant-btn-dangerous')).toBe(false)
    fireEvent.click(within(confirm).getByRole('button', { name: 'Change' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(calls.updateFilter).toHaveBeenCalledWith('tissue', { canonical: 'organ_name' })
  })

  it('edit sends only the changed fields', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Cell type' }))
    const editor = await dialog('Edit Cell type')
    fireEvent.change(within(editor).getByLabelText('Label'), { target: { value: 'Cell types' } })
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.updateFilter).toHaveBeenCalledWith('cell_type', { label: 'Cell types' }))
    expect(modalTitle('Change canonical column?')).toBeNull()
  })

  it('add modal generates key tumor_grade from "Tumor grade" and sends body', async () => {
    const { reload } = renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Add filter/ }))
    const editor = await dialog('Add filter')
    fireEvent.change(within(editor).getByLabelText('Label'), { target: { value: 'Tumor grade' } })
    await waitFor(() => expect((within(editor).getByLabelText('Key') as HTMLInputElement).value).toBe('tumor_grade'))
    fireEvent.change(within(editor).getByLabelText('Canonical column'), { target: { value: 'tumor_grade' } })
    const suggested = within(editor).getByLabelText('Suggested names')
    fireEvent.change(suggested, { target: { value: 'grade' } })
    fireEvent.keyDown(suggested, { key: 'Enter', code: 'Enter', keyCode: 13 })
    fireEvent.click(within(editor).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(calls.addFilter).toHaveBeenCalledWith({
      key: 'tumor_grade', label: 'Tumor grade', canonical: 'tumor_grade', suggested: ['grade'],
    })
  })

  it('a key typed by hand stops following the label, and bad keys are refused', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Add filter/ }))
    const editor = await dialog('Add filter')
    fireEvent.change(within(editor).getByLabelText('Label'), { target: { value: '3D stage!' } })
    await waitFor(() => expect((within(editor).getByLabelText('Key') as HTMLInputElement).value).toBe('f_3d_stage'))
    fireEvent.change(within(editor).getByLabelText('Key'), { target: { value: 'order' } })
    fireEvent.change(within(editor).getByLabelText('Label'), { target: { value: 'Stage' } })
    expect((within(editor).getByLabelText('Key') as HTMLInputElement).value).toBe('order')
    fireEvent.change(within(editor).getByLabelText('Canonical column'), { target: { value: 'stage' } })
    fireEvent.click(within(editor).getByRole('button', { name: 'Add' }))
    expect(await within(editor).findByText('order is reserved')).toBeTruthy()
    expect(calls.addFilter).not.toHaveBeenCalled()
  })

  it('server error shown', async () => {
    result.impl = () => Promise.reject(new Error('organ is already a name of Tissue'))
    const { reload } = renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Cell type' }))
    const editor = await dialog('Edit Cell type')
    fireEvent.change(within(editor).getByLabelText('Label'), { target: { value: 'Organ' } })
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('organ is already a name of Tissue')).toBeTruthy()
    // The editor stays open so the admin can fix the value.
    expect(modalTitle('Edit Cell type')).toBeTruthy()
  })

  it('reloads after a failed save so stale settings recover', async () => {
    // e.g. another admin added a filter: the reorder is refused until the list is fresh.
    result.impl = () => Promise.reject(new Error('order must list every filter exactly once'))
    const { reload } = renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Move Cell type up' }))
    expect(await screen.findByText('order must list every filter exactly once')).toBeTruthy()
    await waitFor(() => expect(reload).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Move Cell type up' }).hasAttribute('disabled')).toBe(false))
  })

  it('a failed reload after a failed save shows only the save error', async () => {
    // Distinct text: antd's message toasts outlive each test's cleanup.
    result.impl = () => Promise.reject(new Error('reorder refused'))
    const { reload } = renderPage(FOUR, () => Promise.reject(new Error('Request failed (500)')))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Move Cell type up' }))
    })
    expect(await screen.findByText('reorder refused')).toBeTruthy()
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(screen.queryByText(/Request failed \(500\)/)).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Move Cell type up' }).hasAttribute('disabled')).toBe(false))
  })

  it('shows a reload failure after a successful save', async () => {
    renderPage(FOUR, () => Promise.reject(new Error('Request failed (500)')))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Move Cell type up' }))
    })
    expect(await screen.findByText(/Request failed \(500\)/)).toBeTruthy()
  })
})
