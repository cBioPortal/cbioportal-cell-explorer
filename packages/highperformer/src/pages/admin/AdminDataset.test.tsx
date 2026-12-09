import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import AdminDataset from './AdminDataset'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset as DatasetT } from './types'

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

function dataset(overrides: Partial<DatasetT>): DatasetT {
  return {
    id: 'id',
    datasource_id: 'src',
    collection_id: 'c1',
    name: 'Alpha Atlas',
    slug: 'alpha',
    path: 'a/b.zarr',
    description: 'desc here',
    is_public: true,
    required_roles: [],
    prompt_addendum: null,
    default_view: null,
    chat_enabled: true,
    anonymous_chat: false,
    mcp_enabled: false,
    metadata: null,
    ...overrides,
  }
}

function renderAt(url: string, datasets: DatasetT[]) {
  const value: AdminData = {
    status: 'ready',
    datasets,
    collections: [{ id: 'c1', name: 'Coll One' } as AdminData['collections'][number]],
    datasources: [{ id: 'src', name: 'Src Name', base_url: 'https://cdn.example/root' } as AdminData['datasources'][number]],
    facets: [],
  }
  render(
    <MemoryRouter initialEntries={[url]}>
      <AdminDataContext.Provider value={value}>
        <Routes>
          <Route path="/admin/datasets/:slug" element={<AdminDataset />} />
        </Routes>
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

describe('AdminDataset', () => {
  it('shows not-found for unknown slug', () => {
    renderAt('/admin/datasets/nope', [dataset({})])
    expect(screen.getByText('No dataset with slug nope')).toBeTruthy()
  })

  it('renders Info for a never-harvested dataset with unknown harvest', () => {
    renderAt('/admin/datasets/alpha', [dataset({})])
    expect(screen.getAllByText('Alpha Atlas').length).toBeGreaterThan(0)
    expect(screen.getByText('Coll One')).toBeTruthy()
    expect(screen.getByText('unknown')).toBeTruthy()
  })

  it('shows the full URL as base_url/path', () => {
    renderAt('/admin/datasets/alpha', [dataset({})])
    expect(screen.getByText('https://cdn.example/root/a/b.zarr')).toBeTruthy()
  })

  it('links to the viewer', () => {
    renderAt('/admin/datasets/alpha', [dataset({})])
    expect(screen.getByText('Open in viewer').closest('a')!.getAttribute('href')).toBe('/view?dataset=alpha')
  })

  it('opens Config with ?tab=config and shows addendum and null default view', () => {
    renderAt('/admin/datasets/alpha?tab=config', [dataset({ prompt_addendum: 'Be terse please' })])
    expect(screen.getByText('Be terse please')).toBeTruthy()
    expect(screen.getByText('None (viewer defaults)')).toBeTruthy()
  })

  it('shows default view JSON when set', () => {
    renderAt('/admin/datasets/alpha?tab=config', [dataset({ default_view: { embedding: 'X_umap', pointSize: 3 } })])
    expect(screen.getByText(/"embedding": "X_umap"/)).toBeTruthy()
    expect(screen.getByText('embedding')).toBeTruthy()
  })
})
