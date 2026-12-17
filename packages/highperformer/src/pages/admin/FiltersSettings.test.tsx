import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import FiltersSettings from './FiltersSettings'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, AdminField, AdminFilter } from './types'

// Results come from a plain function: a vi.fn() wrapping a rejected promise leaves a derived rejection unhandled.
const result = vi.hoisted(() => ({
  impl: (() => Promise.resolve(undefined)) as () => Promise<unknown>,
}))
const calls = vi.hoisted(() => ({ addFilter: vi.fn(), setFilterEnabled: vi.fn(), reorderFilters: vi.fn() }))
vi.mock('./filtersApi', () => ({
  addFilter: (...args: unknown[]) => { calls.addFilter(...args); return result.impl() },
  setFilterEnabled: (...args: unknown[]) => { calls.setFilterEnabled(...args); return result.impl() },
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
  key, label, order, enabled: true, ...extra,
})
const FOUR = [
  filter('tissue', 'Tissue', 10),
  filter('cell_type', 'Cell type', 20),
  filter('disease', 'Disease', 30),
  filter('assay', 'Assay', 40),
]
const NON_FILTERS: AdminField[] = [
  { key: 'organism', label: 'Organism', kind: 'schema', canonical: 'organism', suggested: [], ontologies: [], release: null, has_terms: false, placeholders: [], description: null, filter: null },
  { key: 'tumor_grade', label: 'Tumor grade', kind: 'custom', canonical: 'grade', suggested: [], ontologies: [], release: null, has_terms: false, placeholders: [], description: null, filter: null },
]
const asField = (f: AdminFilter): AdminField => ({
  key: f.key, label: f.label, kind: 'schema', canonical: f.key, suggested: [], ontologies: [], release: null, has_terms: false, placeholders: [], description: null,
  filter: { order: f.order, enabled: f.enabled },
})

const binding = (field: string, column: string | null): AdminDataset['bindings'][number] => ({
  field, state: column ? 'auto' : 'none', column, constant: null, values: column ? ['x'] : null, problem: null,
})
const dataset = (slug: string, bindings: AdminDataset['bindings']): AdminDataset => ({
  id: slug, slug, name: slug, bindings,
} as unknown as AdminDataset)
// only_disease is fed by Disease alone; both is fed by Tissue and Disease; bare has no binding at all.
const DATASETS = [
  dataset('only_disease', [binding('disease', 'disease'), binding('tissue', null)]),
  dataset('both', [binding('tissue', 'tissue'), binding('disease', 'disease')]),
  dataset('bare', []),
]

function Location() {
  return <div data-testid="location">{useLocation().search}</div>
}

function renderPage(filters: AdminFilter[] = FOUR, reload: () => Promise<void> = async () => {}, datasets: AdminDataset[] = DATASETS) {
  const reloadSpy = vi.fn(reload)
  const value = {
    status: 'ready', datasets, collections: [], datasources: [],
    fields: [...filters.map(asField), ...NON_FILTERS],
    filters, reload: reloadSpy, replaceDataset: () => {}, saving: new Set<string>(), setSaving: () => {},
  } as unknown as AdminData
  render(
    <MemoryRouter initialEntries={['/admin/fields?tab=filters']}>
      <AdminDataContext.Provider value={value}>
        <FiltersSettings />
        <Location />
      </AdminDataContext.Provider>
    </MemoryRouter>,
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
    expect(screen.getByText('Homepage filters')).toBeTruthy()
    expect(labelsInOrder()).toEqual(['Tissue', 'Cell type', 'Disease', 'Assay'])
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
      'Disease disappears from the homepage and the Mapping grid. Datasets keep their columns and constants; turning it back on restores them.',
    )).toBeTruthy()
    expect(within(confirm).getByText('1 dataset would have no main filter and move to Unannotated on the homepage.')).toBeTruthy()
    expect(calls.setFilterEnabled).not.toHaveBeenCalled()
    expect(within(confirm).getByRole('button', { name: 'Turn off' }).classList.contains('ant-btn-dangerous')).toBe(true)
    fireEvent.click(within(confirm).getByRole('button', { name: 'Turn off' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(calls.setFilterEnabled).toHaveBeenCalledWith('disease', false)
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
    expect(calls.setFilterEnabled).not.toHaveBeenCalled()
  })

  it('switch on saves immediately', async () => {
    const { reload } = renderPage([...FOUR.slice(0, 3), filter('assay', 'Assay', 40, { enabled: false })])
    fireEvent.click(screen.getByRole('switch', { name: 'Assay on' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(calls.setFilterEnabled).toHaveBeenCalledWith('assay', true)
  })

  it('last enabled filter cannot be switched off', async () => {
    renderPage([filter('tissue', 'Tissue', 10), filter('assay', 'Assay', 20, { enabled: false })])
    const sw = screen.getByRole('switch', { name: 'Tissue on' })
    expect(sw.hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('switch', { name: 'Assay on' }).hasAttribute('disabled')).toBe(false)
    fireEvent.mouseEnter(sw.parentElement!)
    expect(await screen.findByText('At least one filter must stay on')).toBeTruthy()
  })

  it('has no per-filter edit or canonical column (those live on the Fields tab)', () => {
    renderPage()
    expect(screen.queryByRole('button', { name: /^Edit / })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Canonical column' })).toBeNull()
  })

  it('add a field as filter offers only non-filter fields and posts the field', async () => {
    const { reload } = renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Add a field as filter/ }))
    const editor = await dialog('Add a field as filter')
    fireEvent.mouseDown(within(editor).getByRole('combobox'))
    expect(await screen.findByTitle('Organism')).toBeTruthy()
    expect(screen.getByTitle('Tumor grade')).toBeTruthy()
    expect(screen.queryByTitle('Tissue')).toBeNull()
    fireEvent.click(screen.getByTitle('Tumor grade'))
    fireEvent.click(within(editor).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(calls.addFilter).toHaveBeenCalledWith('tumor_grade')
  })

  it('adding a filter opens Mapping on it', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Add a field as filter/ }))
    const editor = await dialog('Add a field as filter')
    fireEvent.mouseDown(within(editor).getByRole('combobox'))
    fireEvent.click(await screen.findByTitle('Organism'))
    fireEvent.click(within(editor).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('?tab=mapping&field=organism'))
    expect(calls.addFilter).toHaveBeenCalledWith('organism')
  })

  it('add is disabled when every field is already a filter', () => {
    const value = {
      status: 'ready', datasets: [], collections: [], datasources: [],
      fields: FOUR.map(asField), filters: FOUR, reload: async () => {}, replaceDataset: () => {},
      saving: new Set<string>(), setSaving: () => {},
    } as unknown as AdminData
    render(
      <MemoryRouter>
        <AdminDataContext.Provider value={value}>
          <FiltersSettings />
        </AdminDataContext.Provider>
      </MemoryRouter>,
    )
    expect(screen.getByRole('button', { name: /Add a field as filter/ }).hasAttribute('disabled')).toBe(true)
  })

  it('server error shown', async () => {
    result.impl = () => Promise.reject(new Error('at least one filter must stay on'))
    renderPage()
    fireEvent.click(screen.getByRole('switch', { name: 'Assay on' }))
    fireEvent.click(within(await dialog('Turn off Assay?')).getByRole('button', { name: 'Turn off' }))
    expect(await screen.findByText('at least one filter must stay on')).toBeTruthy()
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

describe('FiltersSettings homepage state', () => {
  const fed = (slug: string, values: string[]) =>
    ({
      id: slug, slug, name: slug,
      bindings: [{ field: 'tissue', state: 'auto', column: 'tissue', constant: null, values, problem: null }],
      metadata: { status: 'ok', fetched_at: '2026-12-01T00:00:00Z', obs_columns: [{ name: 'tissue', dtype: 'categorical', values }] },
    }) as unknown as AdminDataset

  it("shows each filter's homepage state", () => {
    renderPage([filter('tissue', 'Tissue', 10), filter('assay', 'Assay', 20, { enabled: false })], async () => {}, [fed('a', ['lung']), fed('b', ['liver'])])
    const row = (label: string) => screen.getByText(label, { selector: '[data-label]' }).closest('tr') as HTMLElement
    expect(within(row('Tissue')).getByText('Shown · 2 values · 2 datasets')).toBeTruthy()
    expect(within(row('Assay')).getByText('Off')).toBeTruthy()
  })
})

