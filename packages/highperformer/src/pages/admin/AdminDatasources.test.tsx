import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { selectedKey } from '../../components/AppShell'
import AdminDatasources from './AdminDatasources'
import { createDatasource, deleteDatasource, updateDatasource } from './datasourcesApi'
import { ADMIN_NAV } from './adminNav'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, AdminDatasource } from './types'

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

vi.mock('./datasourcesApi', () => ({ createDatasource: vi.fn(), updateDatasource: vi.fn(), deleteDatasource: vi.fn() }))

afterEach(cleanup)

const reload = vi.fn(async () => {})

const sources: AdminDatasource[] = [
  {
    id: 'cf',
    name: 'public-cdn',
    type: 's3_cloudfront',
    type_description: 'S3 behind CloudFront.',
    base_url: 'https://cdn.example/zarr',
    internal_base_url: null,
    credential_ref: null,
  },
  {
    id: 'tok',
    name: 'zarr-proxy',
    type: 'http_token',
    type_description: 'Token proxy.',
    base_url: 'https://proxy.example',
    internal_base_url: 'http://zarr:8000',
    credential_ref: 'PROXY',
  },
]

const ds = (slug: string, datasource_id: string, o: Partial<AdminDataset> = {}) =>
  ({ id: slug, slug, name: slug, datasource_id, collection_id: null, is_public: true, required_roles: [], ...o }) as AdminDataset

const DEFAULT = [ds('a', 'cf', { collection_id: 'c1' }), ds('b', 'cf', { is_public: false, required_roles: ['lab'] })]

function renderPage(datasets: AdminDataset[] = DEFAULT, url = '/admin/datasources') {
  const value = {
    status: 'ready',
    datasets,
    collections: [{ id: 'c1', name: 'Coll One' }],
    datasources: sources,
    reload,
  } as unknown as AdminData
  render(
    <MemoryRouter initialEntries={[url]}>
      <AdminDataContext.Provider value={value}>
        <AdminDatasources />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

const row = (name: string) => screen.getByText(name).closest('tr') as HTMLElement

describe('AdminDatasources', () => {
  it('shows the columns', () => {
    renderPage()
    for (const col of ['Name', 'Type', 'Public URL', 'Internal URL', 'Credential ref', 'Datasets']) {
      expect(screen.getByRole('columnheader', { name: col })).toBeTruthy()
    }
  })

  it('shows each datasource with its stored type and dataset count', () => {
    renderPage()
    const cf = within(row('public-cdn'))
    expect(cf.getByText('s3_cloudfront')).toBeTruthy()
    expect(cf.getByText('2')).toBeTruthy()
    const tok = within(row('zarr-proxy'))
    expect(tok.getByText('http_token')).toBeTruthy()
    expect(tok.getByText('0')).toBeTruthy()
    expect(tok.getByText('PROXY')).toBeTruthy()
    expect(tok.getByText('http://zarr:8000')).toBeTruthy()
  })

  it('shows a dash for unset values', () => {
    renderPage()
    expect(within(row('public-cdn')).getAllByText('—')).toHaveLength(2)
  })

  it('starts with every row collapsed', () => {
    renderPage()
    expect(screen.queryByRole('link', { name: 'a' })).toBeNull()
  })

  it("expands a row on click to show the type description and that datasource's datasets", () => {
    renderPage()
    fireEvent.click(screen.getByText('public-cdn'))
    expect(screen.getByText('S3 behind CloudFront.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'a' }).getAttribute('href')).toBe('/admin/datasets/a')
    expect(within(screen.getByRole('link', { name: 'b' }).closest('tr') as HTMLElement).getByText('Private · lab')).toBeTruthy()
    expect(within(screen.getByRole('link', { name: 'a' }).closest('tr') as HTMLElement).getByText('Public')).toBeTruthy()
  })

  it('groups the expanded datasets by collection, named collections first', () => {
    renderPage([
      ds('loose', 'cf'),
      ds('all', 'cf', { name: 'Coll One — All Cells', collection_id: 'c1' }),
      ds('t', 'cf', { name: 'Coll One — T cells', collection_id: 'c1' }),
    ])
    fireEvent.click(screen.getByText('public-cdn'))
    const headings = screen.getAllByTestId('collection-heading').map((h) => h.textContent)
    expect(headings).toEqual(['Coll One · 2 datasets', 'No collection · 1 dataset'])
    // Under its collection heading a dataset drops the repeated collection prefix.
    expect(screen.getByRole('link', { name: 'All Cells' }).getAttribute('href')).toBe('/admin/datasets/all')
    expect(screen.queryByRole('columnheader', { name: 'Collection' })).toBeNull()
  })

  it('folds and unfolds a collection by clicking its heading', () => {
    renderPage([ds('all', 'cf', { name: 'Coll One — All Cells', collection_id: 'c1' }), ds('loose', 'cf')])
    fireEvent.click(screen.getByText('public-cdn'))
    fireEvent.click(screen.getByText('Coll One · 1 dataset'))
    expect(screen.queryByRole('link', { name: 'All Cells' })).toBeNull()
    expect(screen.getByRole('link', { name: 'loose' })).toBeTruthy()
    fireEvent.click(screen.getByText('Coll One · 1 dataset'))
    expect(screen.getByRole('link', { name: 'All Cells' })).toBeTruthy()
  })

  it('opens the row named in ?open=', () => {
    renderPage(DEFAULT, '/admin/datasources?open=cf')
    expect(screen.getByRole('link', { name: 'a' })).toBeTruthy()
  })

  it('says so when an expanded datasource has no datasets', () => {
    renderPage(DEFAULT, '/admin/datasources?open=tok')
    expect(screen.getByText('Token proxy.')).toBeTruthy()
    expect(screen.getByText('No datasets')).toBeTruthy()
  })

  it('ignores datasets whose datasource is missing', () => {
    renderPage([ds('orphan', 'gone')])
    expect(within(row('public-cdn')).getByText('0')).toBeTruthy()
  })
})

describe('admin nav', () => {
  it('highlights Datasources, not Datasets, on the datasources page', () => {
    expect(selectedKey('/admin/datasources', ADMIN_NAV)).toBe('datasources')
  })
})

describe('AdminDatasources editing', () => {
  const fill = (dialog: HTMLElement, label: string, value: string) =>
    fireEvent.change(within(dialog).getByLabelText(label), { target: { value } })
  const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement

  it('adds a datasource', async () => {
    vi.mocked(createDatasource).mockResolvedValue(sources[1])
    reload.mockClear()
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Add datasource' }))
    const dialog = await screen.findByRole('dialog')
    fill(dialog, 'Name', 'Lab bucket')
    fireEvent.mouseDown(within(dialog).getByLabelText('Type'))
    fireEvent.click(await screen.findByTitle('http_token'))
    fill(dialog, 'Public URL', 'https://x.org/data')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(createDatasource).toHaveBeenCalledWith({
        name: 'Lab bucket',
        type: 'http_token',
        base_url: 'https://x.org/data',
        internal_base_url: null,
        credential_ref: null,
      }),
    )
    await waitFor(() => expect(reload).toHaveBeenCalled())
  })

  it('edits a datasource without changing its type', async () => {
    vi.mocked(updateDatasource).mockResolvedValue(sources[1])
    renderPage()
    fireEvent.click(within(rowOf('zarr-proxy')).getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Type').closest('.ant-select-disabled')).toBeTruthy()
    fill(dialog, 'Name', 'proxy-2')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(updateDatasource).toHaveBeenCalledWith('tok', {
        name: 'proxy-2',
        base_url: 'https://proxy.example',
        internal_base_url: 'http://zarr:8000',
        credential_ref: 'PROXY',
      }),
    )
  })

  it("a datasource with datasets can't be deleted", async () => {
    renderPage()
    const del = within(rowOf('public-cdn')).getByRole('button', { name: 'Delete' }) as HTMLButtonElement
    expect(del.disabled).toBe(true)
    fireEvent.mouseOver(del.parentElement!)
    expect(await screen.findByText('Used by 2 datasets')).toBeTruthy()
  })

  it('a refused delete shows the server reason', async () => {
    vi.mocked(deleteDatasource).mockRejectedValue(new Error('Datasource still has 1 store'))
    renderPage()
    fireEvent.click(within(rowOf('zarr-proxy')).getByRole('button', { name: 'Delete' }))
    const pop = await waitFor(() => {
      const el = document.querySelector('.ant-popconfirm') as HTMLElement | null
      if (!el) throw new Error('no confirm')
      return el
    })
    fireEvent.click(within(pop).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Datasource still has 1 store')).toBeTruthy()
    expect(screen.getByText('zarr-proxy')).toBeTruthy()
  })
})

