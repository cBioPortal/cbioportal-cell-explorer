import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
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
  ({ key, label, kind: 'schema', canonical: key, suggested: [], description: null, filter }) as AdminField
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
