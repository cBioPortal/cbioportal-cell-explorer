import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import AdminDatasets from './AdminDatasets'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset } from './types'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})

afterEach(cleanup)

type Metadata = NonNullable<AdminDataset['metadata']>

function metadata(overrides: Partial<Metadata> = {}): Metadata {
  return {
    n_obs: 5000,
    n_vars: 20000,
    zarr_version: 3,
    obsm_keys: [],
    obs_columns: [],
    var_columns: [],
    layers: [],
    x_dtype: null,
    x_encoding: null,
    strata: { schema_version: '1', atomic: 'a', coarse: [] },
    fetched_at: '2026-12-01T00:00:00Z',
    last_attempt_at: '2026-12-01T00:00:00Z',
    status: 'ok',
    error: null,
    ...overrides,
  } as Metadata
}

function dataset(overrides: Partial<AdminDataset>): AdminDataset {
  return {
    id: 'id',
    datasource_id: 'src',
    collection_id: null,
    name: 'Name',
    slug: 'slug',
    path: 'p',
    description: null,
    is_public: true,
    required_roles: [],
    prompt_addendum: null,
    default_view: null,
    chat_enabled: false,
    anonymous_chat: false,
    mcp_enabled: false,
    metadata: null,
    ...overrides,
  }
}

const datasets: AdminDataset[] = [
  dataset({ id: '1', name: 'Alpha Atlas', slug: 'alpha', collection_id: 'c1', chat_enabled: true, metadata: metadata() }),
  dataset({ id: '2', name: 'Beta Set', slug: 'beta-slug', is_public: false, required_roles: ['lab'], metadata: null }),
  dataset({
    id: '3',
    name: 'Gamma Data',
    slug: 'gamma',
    metadata: metadata({ status: 'error', error: 'boom unreachable', n_obs: 1000 }),
  }),
]

function renderPage() {
  const value: AdminData = {
    status: 'ready',
    datasets,
    collections: [{ id: 'c1', name: 'Coll One' } as AdminData['collections'][number]],
    datasources: [],
    facets: [],
  }
  render(
    <MemoryRouter>
      <AdminDataContext.Provider value={value}>
        <AdminDatasets />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

describe('AdminDatasets', () => {
  it('renders all dataset names', () => {
    renderPage()
    for (const n of ['Alpha Atlas', 'Beta Set', 'Gamma Data']) {
      expect(screen.getByText(n)).toBeTruthy()
    }
  })

  it('shows unknown strata and em-dash cells for never-harvested row', () => {
    renderPage()
    const row = screen.getByText('Beta Set').closest('tr')!
    expect(within(row).getByText('unknown')).toBeTruthy()
    expect(within(row).getAllByText('—').length).toBeGreaterThan(0)
    expect(within(row).getByText('private')).toBeTruthy()
    expect(within(row).getByText('lab')).toBeTruthy()
  })

  it('shows error status and formatted count on the error row', () => {
    renderPage()
    const row = screen.getByText('Gamma Data').closest('tr')!
    expect(within(row).getByText('error')).toBeTruthy()
    expect(within(row).getByText('1K')).toBeTruthy()
  })

  it('filters by slug', () => {
    renderPage()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'beta-slug' } })
    expect(screen.queryByText('Alpha Atlas')).toBeNull()
    expect(screen.getByText('Beta Set')).toBeTruthy()
    expect(screen.queryByText('Gamma Data')).toBeNull()
  })

  it('filters by collection name', () => {
    renderPage()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'coll one' } })
    expect(screen.getByText('Alpha Atlas')).toBeTruthy()
    expect(screen.queryByText('Beta Set')).toBeNull()
  })

  it('links names to the detail page', () => {
    renderPage()
    expect(screen.getByText('Alpha Atlas').closest('a')!.getAttribute('href')).toBe('/admin/datasets/alpha')
    expect(screen.getByText('Beta Set').closest('a')!.getAttribute('href')).toBe('/admin/datasets/beta-slug')
  })
})
