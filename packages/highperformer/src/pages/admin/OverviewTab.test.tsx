import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import OverviewTab from './tabs/OverviewTab'
import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminDatasource } from './types'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const md = (o: object) => ({ status: 'ok', obs_columns: [], obsm_keys: [], layers: [], ...o }) as unknown as AdminStore['metadata']
const dataset = {
  slug: 'alpha', path: 'a.zarr', is_public: true, required_roles: [], default_view: null,
  metadata: md({ obsm_keys: ['X_active'], zarr_version: 3 }),
} as unknown as AdminDataset
const datasource = { id: 'src', name: 'Src', base_url: 'https://cdn.example' } as AdminDatasource

describe('OverviewTab', () => {
  it("harvest summary shows the selected store's metadata", () => {
    const store = {
      id: 'b', datasource_id: 'src', path: 'new.zarr', is_active: false,
      metadata: md({ obsm_keys: ['X_new'], zarr_version: 2 }),
    } as unknown as AdminStore
    render(<MemoryRouter><OverviewTab dataset={dataset} datasource={datasource} store={store} /></MemoryRouter>)
    expect(screen.getByText('X_new')).toBeTruthy()
    expect(screen.queryByText('X_active')).toBeNull()
    expect(screen.getByText('zarr v2')).toBeTruthy()
    expect(screen.getByText('https://cdn.example/new.zarr')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Refresh metadata/ })).toBeNull()
  })

  it('folds the harvest into Storage', () => {
    const store = {
      id: 'a', datasource_id: 'src', path: 'a.zarr', is_active: true,
      metadata: md({ fetched_at: '2026-12-01T00:00:00', last_attempt_at: '2026-12-01T00:00:00' }),
    } as unknown as AdminStore
    render(<MemoryRouter><OverviewTab dataset={dataset} datasource={datasource} store={store} /></MemoryRouter>)
    expect(screen.queryByText('Harvest')).toBeNull()
    const storage = screen.getByText('Storage').closest('.ant-card') as HTMLElement
    expect(within(storage).getByText('Last harvest')).toBeTruthy()
    expect(within(storage).getByText(/^ok · /)).toBeTruthy()
    expect(within(storage).queryByText('Last success')).toBeNull()
  })

  it('a failed attempt after an earlier success shows both', () => {
    const store = {
      id: 'a', datasource_id: 'src', path: 'a.zarr', is_active: true,
      metadata: md({ status: 'error', fetched_at: '2026-12-01T00:00:00', last_attempt_at: '2026-12-02T00:00:00' }),
    } as unknown as AdminStore
    render(<MemoryRouter><OverviewTab dataset={dataset} datasource={datasource} store={store} /></MemoryRouter>)
    const storage = screen.getByText('Storage').closest('.ant-card') as HTMLElement
    expect(within(storage).getByText(/^error · /)).toBeTruthy()
    expect(within(storage).getByText('Last success')).toBeTruthy()
  })

  it('never harvested says so', () => {
    const store = { id: 'a', datasource_id: 'src', path: 'a.zarr', is_active: true, metadata: null } as unknown as AdminStore
    render(<MemoryRouter><OverviewTab dataset={dataset} datasource={datasource} store={store} /></MemoryRouter>)
    expect(screen.getByText('never harvested')).toBeTruthy()
    expect(screen.queryByText('Last success')).toBeNull()
  })

  it('shows the expression-data rows in Contents for the selected store', () => {
    const store = {
      id: 'b', datasource_id: 'src', path: 'new.zarr', is_active: false,
      metadata: md({ var_columns: ['feature_name'] }),
      descriptors: {
        detected: null, overrides: {},
        effective: { x_value_type: 'unknown', gene_symbol_column: 'feature_name', gene_id_type: 'unknown', gene_reference: 'unknown' },
      },
    } as unknown as AdminStore
    render(<MemoryRouter><OverviewTab dataset={dataset} datasource={datasource} store={store} /></MemoryRouter>)
    expect(screen.getByText('Gene names from')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
  })
})
