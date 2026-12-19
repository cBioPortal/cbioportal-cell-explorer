import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminDatasets from './AdminDatasets'
import { createDataset } from './saveDataset'
import { createCollection } from './collectionsApi'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, AdminField } from './types'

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

const getCoverage = vi.hoisted(() => vi.fn())
vi.mock('./ontologyApi', () => ({ getCoverage }))
vi.mock('./collectionsApi', () => ({ createCollection: vi.fn(), updateCollection: vi.fn(), deleteCollection: vi.fn() }))
vi.mock('./saveDataset', async (orig) => ({ ...(await orig<typeof import('./saveDataset')>()), createDataset: vi.fn() }))

afterEach(cleanup)
beforeEach(() => {
  getCoverage.mockReset()
  getCoverage.mockResolvedValue([
    { slug: 'alpha', level: 'described', missing: [] },
    { slug: 'delta', level: 'harmonised', missing: [] },
    { slug: 'gamma', level: 'explorable', missing: [], fields: [] },
    { slug: 'epsilon', level: 'explorable', missing: [], fields: [] },
  ])
})

const reload = vi.fn(async () => {})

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
    primary_status: 'primary',
    derived_from: [],
    bindings: [],
    metadata: null,
    ...overrides,
  }
}

const datasets: AdminDataset[] = [
  dataset({ id: '1', name: 'Alpha Atlas', slug: 'alpha', collection_id: 'c1', chat_enabled: true, metadata: metadata() }),
  dataset({ id: '4', name: 'Coll One — Delta', slug: 'delta', collection_id: 'c1', metadata: metadata({ n_obs: 2000 }) }),
  dataset({ id: '2', name: 'Beta Set', slug: 'beta-slug', is_public: false, required_roles: ['lab'], metadata: null }),
  dataset({
    id: '3',
    name: 'Gamma Data',
    slug: 'gamma',
    metadata: metadata({ status: 'error', error: 'boom unreachable', n_obs: 1000 }),
  }),
]

const filterFields = [
  { key: 'tissue', label: 'Tissue', canonical: 'tissue', suggested: [], filter: { order: 0, enabled: true } },
  { key: 'assay', label: 'Assay', canonical: 'assay', suggested: [], filter: { order: 1, enabled: true } },
  { key: 'organism', label: 'Organism', canonical: 'organism', suggested: [], filter: null },
] as unknown as AdminField[]
const binding = (field: string, column: string | null) =>
  ({ field, state: 'auto', column, constant: null, values: null, problem: null }) as const
// Assay has no column; Organism has none either but is not a filter.
const gappy = dataset({
  id: '5',
  name: 'Epsilon',
  slug: 'epsilon',
  bindings: [binding('tissue', 'tissue'), binding('assay', null), binding('organism', null)],
  metadata: metadata({ obs_columns: [{ name: 'tissue', dtype: 'categorical', values: ['a'] }] } as Partial<Metadata>),
})

function renderPage(url = '/admin', list = datasets, fields: AdminField[] = []) {
  const value: AdminData = {
    status: 'ready',
    replaceDataset: () => {},
    reload,
    filters: [],
    saving: new Set<string>(),
    setSaving: () => {},
    datasets: list,
    collections: [{ id: 'c1', name: 'Coll One', slug: 'coll-one' } as AdminData['collections'][number]],
    datasources: [{ id: 'src', name: 'Public bucket' } as AdminData['datasources'][number]],
    fields,
  }
  render(
    <MemoryRouter initialEntries={[url]}>
      <AdminDataContext.Provider value={value}>
        <Routes>
          <Route path="/admin" element={<AdminDatasets />} />
          <Route path="/admin/datasets/:slug" element={<div>opened</div>} />
          <Route path="/admin/collections/:slug" element={<div>collection page</div>} />
        </Routes>
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

const rowOf = (text: string) => screen.getByText(text).closest('tr')!

/** The open Select menu (antd keeps closed ones in the page, hidden). */
const openMenu = () =>
  waitFor(() => {
    const menus = [...document.querySelectorAll<HTMLElement>('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')]
    expect(menus.length).toBeGreaterThan(0)
    return menus.at(-1)!
  })

/** Choose `option` in the filter dropdown labelled `label`. */
async function pick(label: string, option: string) {
  const box = () => screen.getByRole('combobox', { name: label })
  await waitFor(() => expect(box().closest('.ant-select')!.className).not.toContain('ant-select-disabled'))
  fireEvent.mouseDown(box())
  fireEvent.click(within(await openMenu()).getByTitle(option))
}

describe('AdminDatasets', () => {
  it('summarises the deployment', () => {
    renderPage()
    expect(screen.getByText('4 datasets · 8K cells · 1 collection')).toBeTruthy()
  })

  it('groups datasets under their collection, with no collection last', () => {
    renderPage()
    const headers = screen.getAllByTestId('group-name').map((el) => el.textContent)
    expect(headers).toEqual(['Coll One', 'No collection'])
    expect(within(rowOf('Coll One')).getByText('· 2 datasets')).toBeTruthy()
    expect(within(rowOf('Coll One')).getByText('7K')).toBeTruthy()
  })

  it('drops the repeated collection prefix from names', () => {
    renderPage()
    expect(screen.getByText('Delta')).toBeTruthy()
    expect(screen.queryByText('Coll One — Delta')).toBeNull()
  })

  it('marks a never-harvested private row', () => {
    renderPage()
    const row = rowOf('Beta Set')
    expect(within(row).getByRole('img', { name: /^Explore: Not harvested, Metadata: Waiting on Explore/ })).toBeTruthy()
    expect(within(row).getByLabelText('Private: lab')).toBeTruthy()
    expect(within(row).getAllByText('—').length).toBeGreaterThan(0)
  })

  it('marks a harvest error and keeps the formatted count', () => {
    renderPage()
    const row = rowOf('Gamma Data')
    expect(within(row).getByRole('img', { name: /^Explore: Harvest failed,/ })).toBeTruthy()
    expect(within(row).getByText('1K')).toBeTruthy()
  })

  it('each row shows its readiness dots, with the level once coverage loads', async () => {
    renderPage()
    const row = rowOf('Alpha Atlas')
    expect(await within(row).findByRole('img', { name: 'Explore: Ready, Metadata: Core fields linked, Chat: Slow' })).toBeTruthy()
    expect(within(row).getByLabelText('Chat')).toBeTruthy()
    expect(screen.queryByRole('columnheader', { name: 'Harvest' })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Strata' })).toBeNull()
    expect(screen.getByRole('columnheader', { name: 'Readiness' })).toBeTruthy()
  })

  it('filters by a section, and back', async () => {
    renderPage()
    await pick('Chat', 'Off (2)')
    expect(screen.getByText('Gamma Data')).toBeTruthy()
    expect(screen.getByText('Delta')).toBeTruthy()
    expect(screen.queryByText('Alpha Atlas')).toBeNull()
    await pick('Chat', 'Any')
    expect(screen.getByText('Alpha Atlas')).toBeTruthy()
  })

  it('a filtered row opens the tab that fixes it', async () => {
    renderPage()
    await pick('Chat', 'Slow (1)')
    expect(screen.getByText('Alpha Atlas').closest('a')!.getAttribute('href')).toBe('/admin/datasets/alpha?tab=strata')
    await pick('Chat', 'Any')
    expect(screen.getByText('Alpha Atlas').closest('a')!.getAttribute('href')).toBe('/admin/datasets/alpha')
  })

  it('filters by metadata level once coverage loads', async () => {
    renderPage()
    await pick('Metadata', 'Ontology mapped (1)')
    expect(screen.getByText('Delta')).toBeTruthy()
    expect(screen.queryByText('Alpha Atlas')).toBeNull()
  })

  it('waits on coverage for metadata, and survives it failing', async () => {
    getCoverage.mockReset()
    getCoverage.mockRejectedValue(new Error('Coverage failed: 403'))
    renderPage()
    await waitFor(() =>
      expect(within(rowOf('Alpha Atlas')).getByRole('img', { name: /Metadata: Not loaded yet/ })).toBeTruthy(),
    )
    expect(screen.getByRole('combobox', { name: 'Metadata' }).closest('.ant-select')!.className).toContain('ant-select-disabled')
    expect(screen.getByText('Gamma Data')).toBeTruthy()
  })

  it('filters by access', async () => {
    renderPage()
    await pick('Access', 'Private (1)')
    expect(screen.getByText('Beta Set')).toBeTruthy()
    expect(screen.queryByText('Alpha Atlas')).toBeNull()
    expect(screen.getByText('Beta Set').closest('a')!.getAttribute('href')).toBe('/admin/datasets/beta-slug?tab=overview')
  })

  it('only offers statuses that some dataset has', async () => {
    renderPage()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Explore' }))
    const menu = await openMenu()
    expect(within(menu).queryByTitle(/^Can't open/)).toBeNull()
    expect(within(menu).getByTitle('Not harvested (1)')).toBeTruthy()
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

  it('starts filtered from ?q= (the dataset page breadcrumb)', () => {
    renderPage('/admin?q=Coll%20One')
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('Coll One')
    expect(screen.getByText('Alpha Atlas')).toBeTruthy()
    expect(screen.queryByText('Beta Set')).toBeNull()
  })

  it('collection name opens its page', async () => {
    renderPage()
    const link = screen.getByRole('link', { name: 'Coll One' })
    expect(link.getAttribute('href')).toBe('/admin/collections/coll-one')
    fireEvent.click(link)
    expect(await screen.findByText('collection page')).toBeTruthy()
  })

  it('a cancelled Add collection starts empty next time', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Add collection' }))
    let dialog = await screen.findByRole('dialog', { name: 'Add collection' })
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Half typed' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add collection' })).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Add collection' }))
    dialog = await screen.findByRole('dialog', { name: 'Add collection' })
    expect((within(dialog).getByLabelText('Name') as HTMLInputElement).value).toBe('')
  })

  it('collection name click does not fold the group', () => {
    renderPage()
    const link = screen.getByRole('link', { name: 'Coll One' })
    link.addEventListener('click', (e) => e.preventDefault())
    fireEvent.click(link)
    expect(screen.getByText('Alpha Atlas')).toBeTruthy()
  })

  it('No collection heading is not a link', () => {
    renderPage()
    expect(screen.queryByRole('link', { name: 'No collection' })).toBeNull()
    expect(screen.getByText('No collection')).toBeTruthy()
  })

  it("Add collection opens the new collection's page", async () => {
    vi.mocked(createCollection).mockResolvedValue({ id: 'n', name: 'New', slug: 'new' } as AdminData['collections'][number])
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Add collection' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add collection' })
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'New' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('collection page')).toBeTruthy()
  })

  it('collapses a group from its header', () => {
    renderPage()
    fireEvent.click(within(rowOf('Coll One')).getByText('· 2 datasets'))
    expect(screen.queryByText('Alpha Atlas')).toBeNull()
    expect(screen.getByText('Beta Set')).toBeTruthy()
  })

  it('links names to the detail page', () => {
    renderPage()
    expect(screen.getByText('Alpha Atlas').closest('a')!.getAttribute('href')).toBe('/admin/datasets/alpha')
    expect(screen.getByText('Beta Set').closest('a')!.getAttribute('href')).toBe('/admin/datasets/beta-slug')
  })

  it('flags missing filters and filters the table by them', async () => {
    renderPage('/admin', [...datasets, gappy], filterFields)
    expect(within(rowOf('Epsilon')).getByLabelText('Filters need attention: Missing: Assay')).toBeTruthy()
    expect(within(rowOf('Beta Set')).queryByLabelText(/Filters need attention/)).toBeNull()
    // Alpha and Delta have no bindings at all, so their filters are unset too, as their dataset pages say.
    await pick('Explore', 'Filters unset (3)')
    expect(screen.getByText('Epsilon')).toBeTruthy()
    expect(screen.getByText('Alpha Atlas')).toBeTruthy()
    expect(screen.queryByText('Beta Set')).toBeNull()
  })

  describe('add dataset', () => {
    const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

    it('adds a dataset and opens it', async () => {
      vi.mocked(createDataset).mockResolvedValue(dataset({ slug: 'lung-atlas' }))
      reload.mockClear()
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Add dataset' }))
      fill('Name', 'Lung Atlas')
      fill('Path', 'lung.zarr')
      expect((screen.getByLabelText('Slug') as HTMLInputElement).value).toBe('lung-atlas')
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      await screen.findByText('opened')
      expect(createDataset).toHaveBeenCalledWith({
        datasource_id: 'src',
        name: 'Lung Atlas',
        slug: 'lung-atlas',
        path: 'lung.zarr',
        collection_id: null,
        description: null,
      })
      expect(reload).toHaveBeenCalled()
    })

    it('an edited slug stops following the name', () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Add dataset' }))
      fill('Name', 'Lung')
      fill('Slug', 'custom')
      fill('Name', 'Lung Atlas')
      expect((screen.getByLabelText('Slug') as HTMLInputElement).value).toBe('custom')
    })

    it("refuses a slug that links can't carry", async () => {
      vi.mocked(createDataset).mockClear()
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Add dataset' }))
      fill('Name', 'Lung Atlas')
      fill('Path', 'lung.zarr')
      fill('Slug', 'lung/atlas')
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      expect(await screen.findByText('Use lowercase letters, numbers, dashes and underscores.')).toBeTruthy()
      expect(createDataset).not.toHaveBeenCalled()
    })

    it('a refused add keeps the form and shows why', async () => {
      vi.mocked(createDataset).mockRejectedValue(new Error('Dataset with this slug already exists'))
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Add dataset' }))
      fill('Name', 'Lung Atlas')
      fill('Path', 'lung.zarr')
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      await screen.findByText('Dataset with this slug already exists')
      expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Lung Atlas')
      await waitFor(() => expect(screen.queryByText('opened')).toBeNull())
    })
  })
})
