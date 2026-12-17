import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { setBinding } from './bindingsApi'
import MappingGrid from './MappingGrid'
import type { AdminDataset, AdminField } from './types'
import { AdminDataContext, type AdminData } from './useAdminData'

vi.mock('./bindingsApi', () => ({ setBinding: vi.fn(), listUnboundColumns: vi.fn() }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const field = (key: string, label: string, filter: AdminField['filter']): AdminField =>
  ({ key, label, kind: 'schema', canonical: key, suggested: [], ontologies: [], release: null, has_terms: false, placeholders: [], description: null, filter }) as AdminField
const FIELDS = [
  field('tissue', 'Tissue', { order: 1, enabled: true }),
  field('assay', 'Assay', { order: 2, enabled: true }),
  field('organism', 'Organism', null),
]

const ds = (slug: string, name: string): AdminDataset =>
  ({
    id: slug, slug, name, collection_id: null, is_public: true, required_roles: [],
    bindings: [],
    metadata: { status: 'ok', fetched_at: '2026-12-01T00:00:00Z', obs_columns: [{ name: 'tissue_type', dtype: 'categorical', values: ['lung'] }] },
  }) as unknown as AdminDataset

function Location() {
  return <div data-testid="location">{useLocation().search}</div>
}

const reload = vi.fn(async () => {})

function renderGrid(search: string, datasets: AdminDataset[] = [ds('a', 'A'), ds('b', 'B')]) {
  const value = {
    status: 'ready', datasets, collections: [], datasources: [], fields: FIELDS, filters: [],
    reload, replaceDataset: () => {}, saving: new Set<string>(), setSaving: () => {},
  } as unknown as AdminData
  render(
    <MemoryRouter initialEntries={[`/admin/fields${search}`]}>
      <AdminDataContext.Provider value={value}>
        <MappingGrid datasets={datasets} collections={[]} fields={FIELDS} />
        <Location />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

const headers = () => screen.getAllByRole('columnheader').map((h) => h.textContent ?? '')
const fieldHeaders = () => headers().map((t) => FIELDS.find((f) => t.startsWith(f.label))?.label).filter(Boolean)

describe('MappingGrid fields shown', () => {
  it('shows filter columns by default', () => {
    renderGrid('?tab=mapping')
    expect(fieldHeaders()).toEqual(['Tissue', 'Assay'])
  })

  it('Show all fields adds the other fields after the filters', async () => {
    renderGrid('?tab=mapping')
    fireEvent.click(screen.getByText('All fields'))
    await waitFor(() => expect(fieldHeaders()).toEqual(['Tissue', 'Assay', 'Organism']))
    expect(screen.getByTestId('location').textContent).toContain('show=all')
  })

  it('?field= shows only that field, even when it is not a filter', async () => {
    renderGrid('?tab=mapping&field=organism')
    expect(fieldHeaders()).toEqual(['Organism'])
    expect(screen.getByText('Showing only Organism.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }))
    await waitFor(() => expect(fieldHeaders()).toEqual(['Tissue', 'Assay']))
  })
})

describe('MappingGrid apply mode', () => {
  const APPLY = '?tab=mapping&field=tissue&column=tissue_type&datasets=a,b,gone'
  const box = (name: string) => screen.getByRole('checkbox', { name: `Include ${name}` }) as HTMLInputElement

  it('apply mode lists the named datasets, ticked', () => {
    renderGrid(APPLY, [ds('a', 'A'), ds('b', 'B'), ds('c', 'C')])
    expect(screen.queryByText('C')).toBeNull()
    expect(box('A').checked).toBe(true)
    expect(box('B').checked).toBe(true)
    expect(screen.getByText('Set Tissue to column tissue_type for 2 datasets.')).toBeTruthy()
  })

  it('Apply to all shown sets each ticked dataset', async () => {
    vi.mocked(setBinding).mockResolvedValue({} as never)
    renderGrid(APPLY)
    fireEvent.click(box('B'))
    fireEvent.click(screen.getByRole('button', { name: 'Apply to all shown' }))
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(setBinding).toHaveBeenCalledTimes(1)
    expect(setBinding).toHaveBeenCalledWith('a', 'tissue', { state: 'column', column: 'tissue_type' })
  })

  it('a failed dataset is named and the rest still save', async () => {
    vi.mocked(setBinding).mockImplementation(async (slug) => {
      if (slug === 'b') throw new Error('Column has no values')
      return {} as never
    })
    renderGrid(APPLY)
    fireEvent.click(screen.getByRole('button', { name: 'Apply to all shown' }))
    expect(await screen.findByText('B: Column has no values')).toBeTruthy()
    expect(setBinding).toHaveBeenCalledWith('a', 'tissue', { state: 'column', column: 'tissue_type' })
    expect(reload).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByTestId('location').textContent).toContain('datasets=b'))
  })

  it('applies only to the rows a search leaves showing', async () => {
    vi.mocked(setBinding).mockResolvedValue({} as never)
    renderGrid(APPLY)
    fireEvent.change(screen.getByPlaceholderText('Search datasets'), { target: { value: 'a' } })
    await waitFor(() => expect(screen.queryByText('B')).toBeNull())
    expect(screen.getByText('Set Tissue to column tissue_type for 1 dataset.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Apply to all shown' }))
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(setBinding).toHaveBeenCalledTimes(1)
    expect(setBinding).toHaveBeenCalledWith('a', 'tissue', { state: 'column', column: 'tissue_type' })
  })
})

