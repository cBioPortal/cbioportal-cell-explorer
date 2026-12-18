import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminDataset, { resolveTab } from './AdminDataset'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset as DatasetT } from './types'
import { refreshMetadata, deleteDataset, updateDataset } from './saveDataset'
import { activateStore, listStores, preflightStore, refreshStore, saveStoreView, type AdminStore } from './storesApi'
import { setBinding } from './bindingsApi'
import { getValueMap } from './valueMapApi'
import type { AdminField, FieldBinding } from './types'

vi.mock('./storesApi', () => ({ listStores: vi.fn(), preflightStore: vi.fn(), activateStore: vi.fn(), refreshStore: vi.fn(), saveStoreView: vi.fn() }))
vi.mock('./bindingsApi', () => ({ setBinding: vi.fn() }))
vi.mock('./valueMapApi', async (orig) => ({ ...(await orig<object>()), getValueMap: vi.fn(), listMapHistory: vi.fn(async () => []) }))
const useConformance = vi.hoisted(() => vi.fn((..._a: unknown[]) => undefined))
vi.mock('./conformanceApi', () => ({ useConformance }))
vi.mock('./saveDataset', async (orig) => ({ ...(await orig<object>()), refreshMetadata: vi.fn(), deleteDataset: vi.fn(), updateDataset: vi.fn() }))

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

const store = (o: Partial<AdminStore>): AdminStore => ({
  id: 's', datasource_id: 'src', path: 'p.zarr', label: null, version: 2, is_active: false, last_live_at: null,
  created_at: '2026-12-01T00:00:00Z', metadata: null, explorable_problems: [], descriptors: null, bindings: [], default_view: null, ...o,
})
const activeStore = store({ id: 'a', path: 'a/b.zarr', version: 1, is_active: true, last_live_at: '2026-12-01T00:00:00Z' })
const newStore = store({ id: 'b', path: 'new.zarr', version: 2 })
// The picker names version 2 by number and file name.
const V2 = /^2 · new\.zarr$/
// Opens version N's actions menu ("⋯") in the Versions table and returns the menu.
const actionsOf = async (version: number) => {
  fireEvent.click(await screen.findByRole('button', { name: `Actions for version ${version}` }))
  return (await screen.findAllByRole('menu')).at(-1) as HTMLElement
}
// Make live in version 2's actions menu (the live row's menu has none).
const rowMakeLive = async () => within(await actionsOf(2)).getByRole('menuitem', { name: 'Make live' })
// Picks a version from the picker at the top of the page.
const pickVersion = (label: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Version' }))
  fireEvent.click(screen.getAllByText(label).at(-1) as HTMLElement)
}

beforeEach(() => {
  vi.mocked(listStores).mockReset().mockResolvedValue({ data: [activeStore] })
  vi.mocked(preflightStore).mockReset()
  vi.mocked(activateStore).mockReset()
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
    primary_status: 'primary',
    derived_from: [],
    bindings: [],
    metadata: null,
    ...overrides,
  }
}

function Location() {
  return <div data-testid="location">{useLocation().search}</div>
}

function renderAt(
  url: string,
  datasets: DatasetT[],
  replaceDataset: (d: DatasetT) => void = () => {},
  reload: () => Promise<void> = async () => {},
  basename?: string,
  fields: AdminField[] = [],
) {
  const value: AdminData = {
    status: 'ready',
    replaceDataset,
    reload,
    filters: [],
    saving: new Set<string>(),
    setSaving: () => {},
    datasets,
    collections: [{ id: 'c1', name: 'Coll One', slug: 'coll-one' } as AdminData['collections'][number]],
    datasources: [{ id: 'src', name: 'Src Name', base_url: 'https://cdn.example/root' } as AdminData['datasources'][number]],
    fields,
  }
  render(
    <MemoryRouter initialEntries={[basename ? `${basename}${url}` : url]} basename={basename}>
      <AdminDataContext.Provider value={value}>
        <Routes>
          <Route path="/admin/datasets/:slug" element={<AdminDataset />} />
          <Route path="/admin" element={<div>dataset list</div>} />
        </Routes>
        <Location />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

type Metadata = NonNullable<DatasetT['metadata']>

function metadata(overrides: Partial<Metadata> = {}): Metadata {
  return {
    n_obs: 373000,
    n_vars: 21000,
    zarr_version: 3,
    obsm_keys: ['X_pca', 'X_umap'],
    obs_columns: [],
    var_columns: [],
    layers: [],
    x_dtype: 'float32',
    x_encoding: 'dense',
    strata: { schema_version: '1', atomic: null, coarse: [{ slug: 'a', axes: ['a'], n_strata: 2 }, { slug: 'b', axes: ['b'], n_strata: 3 }] },
    fetched_at: '2026-12-01T00:00:00',
    last_attempt_at: '2026-12-01T00:00:00',
    status: 'ok',
    error: null,
    ...overrides,
  } as Metadata
}

describe('AdminDataset', () => {
  it('refetches the level each time the Overview tab is shown again', async () => {
    renderAt('/admin/datasets/alpha', [dataset({})])
    await waitFor(() => expect(listStores).toHaveBeenCalled())
    const versions = () => new Set(useConformance.mock.calls.map((c) => c[2]))
    const before = versions().size
    fireEvent.click(screen.getByRole('tab', { name: 'Versions' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    await waitFor(() => expect(versions().size).toBeGreaterThan(before))
  })

  it('refetches the level on every tab change, since the level chip shows on every tab', async () => {
    renderAt('/admin/datasets/alpha?tab=fields', [dataset({})])
    await waitFor(() => expect(listStores).toHaveBeenCalled())
    // The newest version asked for; earlier tests' calls stay in the mock.
    const latest = () => Number(useConformance.mock.calls.at(-1)?.[2] ?? 0)
    const before = latest()
    fireEvent.click(screen.getByRole('tab', { name: 'Versions' }))
    await waitFor(() => expect(latest()).toBeGreaterThan(before))
  })

  it('a missing item in the level ladder opens its tab on its field', async () => {
    useConformance.mockReturnValue({
      schema_version: '1', level: 'described',
      missing: { explorable: [], described: [], harmonised: [{ text: 'Disease: 3 values not confirmed', tab: 'ontology', field: 'disease' }] },
    } as never)
    try {
      renderAt('/admin/datasets/alpha?tab=fields', [dataset({ metadata: metadata() })])
      fireEvent.click(within(screen.getByTestId('readiness-strip')).getByRole('button', { name: /^Readiness/ }))
      expect((await screen.findByTestId('readiness-section-metadata')).textContent).toContain('Core fields linked')
      fireEvent.click(await screen.findByRole('button', { name: 'Disease: 3 values not confirmed' }))
      await waitFor(() => expect(screen.getByTestId('location').textContent).toContain('field=disease'))
      expect(screen.getByTestId('location').textContent).toContain('tab=ontology')
    } finally {
      useConformance.mockReturnValue(undefined)
    }
  })

  it('shows not-found for unknown slug', () => {
    renderAt('/admin/datasets/nope', [dataset({})])
    expect(screen.getByText('No dataset with slug nope')).toBeTruthy()
  })

  it('heads the page with collection and short name; the slug is in Details', () => {
    renderAt('/admin/datasets/alpha', [dataset({ name: 'Coll One — All Cells' })])
    const header = screen.getByTestId('dataset-header')
    expect(within(header).getByRole('link', { name: 'Coll One' }).getAttribute('href')).toBe('/admin/collections/coll-one')
    expect(within(header).getByRole('heading', { name: 'All Cells' })).toBeTruthy()
    expect(within(screen.getByTestId('dataset-details')).getByText('alpha')).toBeTruthy()
  })

  it('the trail links to Datasets and the collection', () => {
    renderAt('/admin/datasets/alpha', [dataset({ collection_id: 'c1' })])
    const header = screen.getByTestId('dataset-header')
    expect(within(header).getByRole('link', { name: 'Datasets' }).getAttribute('href')).toBe('/admin')
    expect(within(header).getByRole('link', { name: 'Coll One' }).getAttribute('href')).toBe('/admin/collections/coll-one')
  })

  it('the header keeps only Open in viewer as an action, and no slug', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    const header = screen.getByTestId('dataset-header')
    expect(within(header).queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(within(header).queryByRole('button', { name: /Refresh metadata/ })).toBeNull()
    expect(within(header).queryByText('alpha')).toBeNull()
    expect(within(header).getByRole('link', { name: /Open in viewer/ }).getAttribute('href')).toBe('/view?dataset=alpha')
  })

  it('Open in viewer links under the app base path, so copied links work', () => {
    renderAt('/admin/datasets/alpha', [dataset({})], undefined, undefined, '/base')
    const link = within(screen.getByTestId('dataset-header')).getByRole('link', { name: /Open in viewer/ })
    expect(link.getAttribute('href')).toBe('/base/view?dataset=alpha')
  })

  it('the size row never starts with a separator', async () => {
    vi.mocked(listStores).mockResolvedValue({ data: [activeStore, newStore] })
    renderAt('/admin/datasets/alpha?store=b', [dataset({})])
    await screen.findByRole('button', { name: 'Compare with live' })
    expect(screen.getByTestId('dataset-size').textContent?.trim().startsWith('·')).toBe(false)
  })

  it('Overview starts with the Details card', async () => {
    renderAt('/admin/datasets/alpha', [dataset({ collection_id: 'c1', metadata: metadata() })])
    const details = screen.getByTestId('dataset-details')
    expect(within(details).getByText('alpha')).toBeTruthy()
    fireEvent.click(within(details).getByRole('button', { name: 'Edit' }))
    expect(await screen.findByRole('dialog', { name: 'Edit dataset' })).toBeTruthy()
  })

  it('summarises size in the header line and status in the strip', async () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    const header = screen.getByTestId('dataset-header')
    expect(within(header).getByText(/373K cells/)).toBeTruthy()
    expect(within(header).getByText(/21K genes/)).toBeTruthy()
    const strip = within(header).getByTestId('readiness-strip')
    fireEvent.click(within(strip).getByRole('button', { name: /^Readiness/ }))
    expect((await screen.findByTestId('readiness-section-chat')).textContent).toContain('2 shortcut tables')
    expect(screen.getByTestId('readiness-section-explore').textContent).toMatch(/Harvested /)
  })

  it('status strip is in the header on every tab', () => {
    renderAt('/admin/datasets/alpha?tab=fields', [dataset({ metadata: metadata() })])
    const strip = within(screen.getByTestId('dataset-header')).getByTestId('readiness-strip')
    expect(within(strip).getByRole('button', { name: /^Readiness/ })).toBeTruthy()
    expect(within(strip).getByText('Public')).toBeTruthy()
  })

  it('header shows each status once', () => {
    renderAt('/admin/datasets/alpha', [dataset({ is_public: false, required_roles: ['lab', 'core'], chat_enabled: true, metadata: metadata() })])
    const header = screen.getByTestId('dataset-header')
    expect(within(header).getAllByRole('button', { name: /^Readiness/ })).toHaveLength(1)
    expect(within(header).getAllByText(/Private/)).toHaveLength(1)
    expect(within(header).queryByText(/Chat on/)).toBeNull()
    expect(within(header).queryByLabelText('Harvested')).toBeNull()
    expect(within(header).getByText('Private · lab, core')).toBeTruthy()
    expect(screen.getAllByTestId('readiness-strip')).toHaveLength(1)
  })

  it('says not harvested for a dataset with no metadata', () => {
    renderAt('/admin/datasets/alpha', [dataset({})])
    expect(within(screen.getByTestId('readiness-strip')).getByRole('img', { name: /^Explore: Not harvested, / })).toBeTruthy()
  })

  it('puts a harvest error in a banner under the header', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata({ status: 'error', error: 'store unreachable' }) })])
    expect(within(screen.getByRole('alert')).getByText('Harvest failed')).toBeTruthy()
    expect(screen.getByText('store unreachable')).toBeTruthy()
  })

  it('renders without duplicate React keys', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    expect(spy.mock.calls.some((c) => String(c[0]).includes('same key'))).toBe(false)
    spy.mockRestore()
  })

  it('has no Refresh metadata button on the Overview; the Versions table refreshes each version', async () => {
    vi.mocked(listStores).mockResolvedValue({ data: [activeStore, newStore] })
    vi.mocked(refreshStore).mockResolvedValue({ data: activeStore })
    vi.mocked(refreshMetadata).mockReset()
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    await waitFor(() => expect(listStores).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('button', { name: /Refresh metadata/ })).toBeNull()
    cleanup()
    renderAt('/admin/datasets/alpha?tab=stores', [dataset({ metadata: metadata() })])
    const rows = await waitFor(() => {
      const r = Array.from(document.querySelectorAll<HTMLElement>('.ant-table-tbody tr.ant-table-row'))
      expect(r).toHaveLength(2)
      return r
    })
    expect(rows).toHaveLength(2)
    const calls = vi.mocked(listStores).mock.calls.length
    fireEvent.click(within(await actionsOf(1)).getByRole('menuitem', { name: 'Refresh metadata' }))
    await waitFor(() => expect(refreshStore).toHaveBeenCalledWith('alpha', activeStore.id))
    // Reloads the versions (and the dataset) so the header follows the new harvest.
    await waitFor(() => expect(vi.mocked(listStores).mock.calls.length).toBeGreaterThan(calls))
  })

  it('the failed-harvest banner links to this dataset\'s logs', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata({ status: 'error', error: 'boom' }) })])
    expect(within(screen.getByRole('alert')).getByRole('link', { name: 'See logs' }).getAttribute('href')).toBe('/admin/logs?dataset=alpha')
  })

  it('shows storage with the full URL', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    expect(screen.getByRole('link', { name: 'Src Name' }).getAttribute('href')).toBe('/admin/datasources?open=src')
    expect(screen.getByText('https://cdn.example/root/a/b.zarr')).toBeTruthy()
    expect(screen.getByText('zarr v3 · float32 · dense')).toBeTruthy()
  })

  it('lists embeddings and private roles', () => {
    renderAt('/admin/datasets/alpha', [dataset({ is_public: false, required_roles: ['lab'], metadata: metadata() })])
    expect(screen.getByText('X_pca, X_umap')).toBeTruthy()
    cleanup()
    renderAt('/admin/datasets/alpha?tab=config', [dataset({ is_public: false, required_roles: ['lab'], metadata: metadata() })])
    expect(screen.getByText('Private')).toBeTruthy()
    expect(within(screen.getByRole('combobox', { name: 'Allowed roles' }).closest('.ant-select') as HTMLElement).getByText('lab')).toBeTruthy()
  })

  it('links to the viewer', () => {
    renderAt('/admin/datasets/alpha', [dataset({})])
    expect(screen.getByText('Open in viewer').closest('a')!.getAttribute('href')).toBe('/view?dataset=alpha')
  })

  it('shows editable switches for chat, anonymous chat and MCP on Config', () => {
    renderAt('/admin/datasets/alpha?tab=config', [dataset({ chat_enabled: true, anonymous_chat: false, mcp_enabled: true })])
    const checked = (name: string) => screen.getByRole('switch', { name }).getAttribute('aria-checked')
    expect(checked('Chat')).toBe('true')
    expect(checked('Anonymous chat')).toBe('false')
    expect(checked('MCP')).toBe('true')
  })

  it('offers addendum and default view editing on Config', () => {
    renderAt('/admin/datasets/alpha?tab=config', [dataset({})])
    expect(screen.getByRole('button', { name: 'Edit addendum' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Edit JSON' })).toBeTruthy()
  })

  it('opens the Overview, with access and the default view, for old config and info links', () => {
    renderAt('/admin/datasets/alpha?tab=config', [dataset({ prompt_addendum: 'Be terse please' })])
    expect(screen.getByText('Be terse please')).toBeTruthy()
    expect(screen.getByText('None (viewer defaults)')).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Overview', selected: true })).toBeTruthy()
    cleanup()
    renderAt('/admin/datasets/alpha?tab=info', [dataset({})])
    expect(screen.getByRole('tab', { name: 'Overview', selected: true })).toBeTruthy()
  })

  it('resolveTab maps old keys', () => {
    expect(resolveTab('config', null)).toEqual({ tab: 'overview', section: 'storage' })
    expect(resolveTab('info', null).tab).toBe('overview')
    expect(resolveTab('tags', null).tab).toBe('fields')
    expect(resolveTab('stores', null).tab).toBe('versions')
    expect(resolveTab('ontology', null).tab).toBe('ontology')
    expect(resolveTab('performance', null)).toEqual({ tab: 'diagnostics', section: 'performance' })
    expect(resolveTab('storage', null)).toEqual({ tab: 'diagnostics', section: 'storage' })
    expect(resolveTab('strata', null).tab).toBe('strata')
    expect(resolveTab('diagnostics', 'bogus').section).toBe('storage')
    // Inspect only ever existed on the unreleased admin-frame branch; its links still land.
    expect(resolveTab('inspect', null).tab).toBe('strata')
    expect(resolveTab('inspect', 'strata').tab).toBe('strata')
    expect(resolveTab('inspect', 'performance')).toEqual({ tab: 'diagnostics', section: 'performance' })
    expect(resolveTab('nope', null).tab).toBe('overview')
    expect(resolveTab(null, null).tab).toBe('overview')
  })

  it('tabs read Overview, Field mapping, Ontology mapping, Versions, Strata, Diagnostics', () => {
    renderAt('/admin/datasets/alpha', [dataset({})])
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Overview', 'Field mapping', 'Ontology mapping', 'Versions', 'Strata', 'Diagnostics'])
  })

  it('the Overview holds access and features and the default view', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    expect(screen.getByText('Access & features')).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Public' })).toBeTruthy()
    expect(screen.getByText('Default view')).toBeTruthy()
  })

  it('old performance link opens Diagnostics on Performance', () => {
    renderAt('/admin/datasets/alpha?tab=performance', [dataset({ metadata: metadata() })])
    expect(screen.getByRole('tab', { name: 'Diagnostics', selected: true })).toBeTruthy()
    expect(screen.getByText(/Sessions recorded in this browser/)).toBeTruthy()
  })

  it('Contents links to the Fields tab', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    expect(screen.getByRole('link', { name: /see Field mapping/ }).getAttribute('href')).toContain('tab=fields')
  })

  it('readiness strip follows the selected store', async () => {
    const noStrata = store({ id: 'b', path: 'new.zarr', label: 'v2', metadata: metadata({ strata: { schema_version: '1', atomic: null, coarse: [] } }) })
    vi.mocked(listStores).mockResolvedValue({ data: [activeStore, noStrata] })
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    const dots = () => within(screen.getByTestId('readiness-strip')).getByRole('img', { name: /^Explore:/ })
    expect(dots().getAttribute('aria-label')).toContain('Chat: Fast')
    cleanup()
    renderAt('/admin/datasets/alpha?store=b', [dataset({ metadata: metadata() })])
    await waitFor(() => expect(dots().getAttribute('aria-label')).toContain('Chat: Slow'))
  })

  it('a readiness item opens its tab', () => {
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    fireEvent.click(screen.getByRole('tab', { name: 'Versions' }))
    fireEvent.click(within(screen.getByTestId('readiness-strip')).getByText('Public'))
    expect(screen.getByRole('tab', { name: 'Overview', selected: true })).toBeTruthy()
  })

  it('opens the Field mapping tab for old tags tab links', () => {
    renderAt('/admin/datasets/alpha?tab=tags', [dataset({})])
    expect(screen.getByRole('tab', { name: 'Field mapping', selected: true })).toBeTruthy()
  })

  it('shows default view JSON when set', () => {
    renderAt('/admin/datasets/alpha?tab=config', [dataset({ default_view: { embedding: 'X_umap', pointSize: 3 } })])
    expect(screen.getByText(/"embedding": "X_umap"/)).toBeTruthy()
    expect(screen.getByText('embedding')).toBeTruthy()
  })

  describe('stores', () => {
    const twoStores = () => vi.mocked(listStores).mockResolvedValue({ data: [activeStore, newStore] })

    it('a version that is not live: Compare with live, and Open in viewer opens that version', async () => {
      twoStores()
      renderAt('/admin/datasets/alpha?store=b', [dataset({ metadata: metadata() })])
      expect(await screen.findByRole('button', { name: 'Compare with live' })).toBeTruthy()
      const header = screen.getByTestId('dataset-header')
      expect(within(header).getByRole('link', { name: /Open in viewer/ }).getAttribute('href')).toBe('/view?dataset=alpha&store=b')
      expect(screen.queryByText('Preview')).toBeNull()
      expect(screen.getByText('2 · new.zarr')).toBeTruthy()
    })

    it('a version that is not live shows its actions beside the picker, with no stage word or banner', async () => {
      twoStores()
      vi.mocked(preflightStore).mockResolvedValue({ data: { explorable_problems: [], warnings: [] } })
      renderAt('/admin/datasets/alpha?store=b', [dataset({ metadata: metadata() })])
      const bar = await screen.findByTestId('version-bar')
      await within(bar).findByText(V2)
      expect(within(bar).queryByText(/^(Draft|Ready|New|Previous|Live)$/)).toBeNull()
      expect(within(bar).queryByRole('button', { name: 'Make live' })).toBeNull()
      expect(screen.queryByText(/Viewing version|All tabs display|Previewing|Back to active/)).toBeNull()
      expect(screen.queryByRole('button', { name: 'Switch to live' })).toBeNull()
      fireEvent.click(within(bar).getByRole('button', { name: 'Compare with live' }))
      expect(screen.getByRole('tab', { name: 'Versions', selected: true })).toBeTruthy()
      // On the Versions tab: Make live only in the version's row menu, not in the comparison, none for the live row.
      const panel = (await screen.findByTestId('compare-title')).closest('.ant-card') as HTMLElement
      expect(within(panel).queryByRole('button', { name: 'Make live' })).toBeNull()
      expect(within(await actionsOf(1)).queryByRole('menuitem', { name: 'Make live' })).toBeNull()
      expect(await rowMakeLive()).toBeTruthy()
    })

    it('tags the cards that follow the picked version; the tab names stay plain', async () => {
      vi.mocked(listStores).mockResolvedValue({ data: [activeStore, { ...newStore, metadata: metadata() }] })
      renderAt('/admin/datasets/alpha?store=b', [dataset({ metadata: metadata() })])
      await screen.findByText(V2)
      for (const tab of ['Overview', 'Field mapping', 'Ontology mapping', 'Versions', 'Strata', 'Diagnostics'])
        expect(screen.getByRole('tab', { name: tab })).toBeTruthy()
      const title = (text: string) => screen.getByText(text).closest('.ant-card-head-title')?.textContent
      expect(title('Storage')).toBe('StorageVersion 2')
      expect(title('Contents')).toBe('ContentsVersion 2')
      expect(title('Default view')).toBe('Default viewVersion 2')
      expect(title('Access & features')).toBe('Access & features')
      fireEvent.click(screen.getByRole('tab', { name: 'Field mapping' }))
      await waitFor(() => expect(screen.getByRole('tabpanel').textContent).toContain('Version 2'))
      fireEvent.click(screen.getByRole('tab', { name: 'Diagnostics' }))
      await waitFor(() => expect(screen.getByRole('tabpanel').textContent).toContain('Version 2'))
    })

    it('the live store shows no banner', async () => {
      twoStores()
      renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
      expect(await screen.findByText('1 · b.zarr')).toBeTruthy()
      const bar = screen.getByTestId('version-bar')
      expect(within(bar).getAllByText('Live').length).toBeGreaterThan(0)
      expect(within(bar).queryByRole('button', { name: 'Compare with live' })).toBeNull()
      expect(screen.queryByText(/^Version \d$/)).toBeNull()
      expect(screen.getByRole('tab', { name: 'Field mapping' })).toBeTruthy()
    })

    it('the live store has no Make live, and Open in viewer opens the live version', async () => {
      twoStores()
      renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
      expect(await screen.findByText('1 · b.zarr')).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Make live' })).toBeNull()
      const header = screen.getByTestId('dataset-header')
      expect(within(header).getByRole('link', { name: /Open in viewer/ }).getAttribute('href')).toBe('/view?dataset=alpha')
    })

    it('a dataset with one store shows no version picker and no banner', async () => {
      renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
      await waitFor(() => expect(listStores).toHaveBeenCalled())
      expect(screen.queryByRole('combobox', { name: 'Version' })).toBeNull()
      expect(screen.queryByText(/Version \d/)).toBeNull()
      expect(screen.getByRole('tab', { name: 'Field mapping' })).toBeTruthy()
    })

    it('unknown ?store falls back to live', async () => {
      twoStores()
      renderAt('/admin/datasets/alpha?store=nope', [dataset({ metadata: metadata() })])
      expect(await screen.findByText('1 · b.zarr')).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Make live' })).toBeNull()
    })

    it('Make live warns about a filter with no source in that version', async () => {
      const tissue = { key: 'tissue', label: 'Tissue', kind: 'schema', canonical: 'tissue', suggested: [], ontologies: [], release: null, description: null, filter: { order: 1, enabled: true } } as unknown as AdminField
      const harvested = metadata({ obs_columns: [{ name: 'ct', dtype: 'categorical' as const, values: ['T'], cardinality: 1 }] })
      const draft = { ...newStore, metadata: harvested, bindings: [{ field: 'tissue', state: 'column', column: 'tissue', constant: null, values: ['lung'], problem: null } as FieldBinding] }
      vi.mocked(listStores).mockResolvedValue({ data: [activeStore, draft] })
      vi.mocked(preflightStore).mockResolvedValue({ data: { explorable_problems: [], warnings: [] } })
      renderAt('/admin/datasets/alpha?store=b&tab=stores', [dataset({ metadata: metadata() })], undefined, undefined, undefined, [tissue])
      fireEvent.click(await rowMakeLive())
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Make version 2 live?')).toBeTruthy()
      expect(within(dialog).getByText('Visitors will be shown version 2 instead of version 1.')).toBeTruthy()
      expect(within(dialog).getByText('The Tissue filter has no column assigned in version 2.')).toBeTruthy()
      expect(within(dialog).queryByText(/requirements are not met/)).toBeNull()
    })

    it('activate disabled with problems tooltip when not explorable', async () => {
      vi.mocked(listStores).mockResolvedValue({ data: [activeStore, { ...newStore, explorable_problems: ['X is missing'] }] })
      vi.mocked(preflightStore).mockResolvedValue({ data: { explorable_problems: ["X is missing"], warnings: [] } })
      renderAt('/admin/datasets/alpha?store=b&tab=stores', [dataset({ metadata: metadata() })])
      const item = await rowMakeLive()
      expect(item.getAttribute('aria-disabled')).toBe('true')
      fireEvent.click(item)
      expect(preflightStore).not.toHaveBeenCalled()
      fireEvent.mouseEnter(within(item).getByText('Make live'))
      expect((await screen.findByRole('tooltip')).textContent).toContain('X is missing')
    })

    it('activate shows preflight warnings then activates and reloads', async () => {
      twoStores()
      vi.mocked(preflightStore).mockResolvedValue({ data: { explorable_problems: [], warnings: ['No strata tables'] } })
      vi.mocked(activateStore).mockResolvedValue({ data: dataset({}) })
      const reload = vi.fn(async () => {})
      renderAt('/admin/datasets/alpha?store=b&tab=stores', [dataset({ metadata: metadata() })], () => {}, reload)
      fireEvent.click(await rowMakeLive())
      expect(await screen.findByText('No strata tables')).toBeTruthy()
      expect(activateStore).not.toHaveBeenCalled()
      vi.mocked(listStores).mockResolvedValue({ data: [{ ...activeStore, is_active: false }, { ...newStore, is_active: true }] })
      const dialog = screen.getByRole('dialog')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Make live' }))
      await waitFor(() => expect(activateStore).toHaveBeenCalledWith('alpha', 'b'))
      await waitFor(() => expect(reload).toHaveBeenCalled())
      // The selector returns to the now-active store.
      expect(await screen.findByText('2 · new.zarr')).toBeTruthy()
      expect(screen.queryByText('Preview')).toBeNull()
    })

    it('activation dialog lists drift and still allows Activate', async () => {
      twoStores()
      vi.mocked(preflightStore).mockResolvedValue({
        data: {
          explorable_problems: [], warnings: [],
          drift: [
            { field: 'cell_type', label: 'Cell type', unmapped: 3, orphaned: 2 },
            { field: 'tissue', label: 'Tissue', unmapped: 0, orphaned: 0 },
            { field: 'disease', label: 'Disease', unmapped: null, orphaned: null },
          ],
        },
      })
      renderAt('/admin/datasets/alpha?store=b&tab=stores', [dataset({ metadata: metadata() })])
      fireEvent.click(await rowMakeLive())
      expect(await screen.findByText('Cell type: 3 new values have no ontology mapping.')).toBeTruthy()
      expect(screen.getByText('Cell type: 2 mapped values do not occur in this version.')).toBeTruthy()
      expect(screen.getByText('Disease: values have not been recorded for this version.')).toBeTruthy()
      expect(screen.queryByText(/Tissue/)).toBeNull()
      const ok = within(screen.getByRole('dialog')).getByRole('button', { name: 'Make live' }) as HTMLButtonElement
      expect(ok.disabled).toBe(false)
    })

    it('activation dialog uses the singular for one value', async () => {
      twoStores()
      vi.mocked(preflightStore).mockResolvedValue({
        data: { explorable_problems: [], warnings: [], drift: [{ field: 'cell_type', label: 'Cell type', unmapped: 1, orphaned: 1 }] },
      })
      renderAt('/admin/datasets/alpha?store=b&tab=stores', [dataset({ metadata: metadata() })])
      fireEvent.click(await rowMakeLive())
      expect(await screen.findByText('Cell type: 1 new value has no ontology mapping.')).toBeTruthy()
      expect(screen.getByText('Cell type: 1 mapped value does not occur in this version.')).toBeTruthy()
    })

    it('header summary and harvest alert follow the selected store', async () => {
      const failed = metadata({ n_obs: 52000, n_vars: 9000, status: 'error', error: 'store unreachable', strata: null as never })
      vi.mocked(listStores).mockResolvedValue({ data: [activeStore, { ...newStore, metadata: failed }] })
      renderAt('/admin/datasets/alpha?store=b', [dataset({ is_public: false, required_roles: ['lab'], metadata: metadata() })])
      await screen.findByRole('button', { name: 'Compare with live' })
      const header = screen.getByTestId('dataset-header')
      expect(within(header).getByText(/52K cells/)).toBeTruthy()
      expect(within(header).getByText(/9K genes/)).toBeTruthy()
      expect(within(header).queryByText(/373K cells/)).toBeNull()
      expect(screen.getAllByRole('alert').some((a) => a.textContent?.includes('Harvest failed'))).toBe(true)
      expect(screen.getByText('store unreachable')).toBeTruthy()
      // Access stays the dataset's.
      expect(within(header).getByText('Private · lab')).toBeTruthy()
    })

    it('header describes the active store while it is selected', async () => {
      twoStores()
      renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
      await screen.findByText('1 · b.zarr')
      expect(within(screen.getByTestId('dataset-header')).getByText(/373K cells/)).toBeTruthy()
      expect(screen.queryByRole('alert')).toBeNull()
    })

    describe('tabs follow the selected store', () => {
      const cellType = { key: 'cell_type', label: 'Cell type', kind: 'schema', canonical: 'cell_type', suggested: [], ontologies: [], release: null, description: null, filter: null } as unknown as AdminField
      const link = (column: string): FieldBinding => ({ field: 'cell_type', state: 'column', column, constant: null, values: ['T'], problem: null })
      const cols = (name: string) => [{ name, dtype: 'categorical' as const, values: ['T'], cardinality: 1 }]
      const live = () => dataset({ metadata: metadata({ obs_columns: cols('ct') }), bindings: [link('ct')], default_view: { pointSize: 2 } })
      const liveStore = { ...activeStore, metadata: metadata({ obs_columns: cols('ct') }), bindings: [link('ct')], default_view: { pointSize: 2 } }
      const draft = { ...newStore, metadata: metadata({ obs_columns: cols('CellType') }), bindings: [link('CellType')], default_view: null }
      beforeEach(() => {
        vi.mocked(listStores).mockResolvedValue({ data: [liveStore, draft] })
        vi.mocked(setBinding).mockReset().mockResolvedValue({ ...link('CellType'), state: 'auto' })
        vi.mocked(saveStoreView).mockReset().mockResolvedValue({ data: draft })
        vi.mocked(updateDataset).mockReset()
        vi.mocked(getValueMap).mockReset().mockResolvedValue({ recorded: true, fields: [] })
      })
      const source = () => within(screen.getByTestId('field-cell_type')).getAllByText(/ct|CellType/).map((x) => x.textContent).join(' ')

      it("Fields shows the draft's links, and the live ones again after switching back", async () => {
        renderAt('/admin/datasets/alpha?store=b&tab=fields', [live()], undefined, undefined, undefined, [cellType])
        await screen.findByText(V2)
        expect(source()).toContain('CellType')
        expect(source()).not.toMatch(/\bct\b/)
        pickVersion('1 · b.zarr')
        await waitFor(() => expect(source()).toMatch(/\bct\b/))
        expect(source()).not.toContain('CellType')
      })

      it("a draft's tabs wait for its store: nothing to edit while the stores load", async () => {
        vi.mocked(listStores).mockReturnValue(new Promise(() => {}))
        for (const tab of ['fields', 'ontology', 'overview']) {
          renderAt(`/admin/datasets/alpha?store=b&tab=${tab}`, [live()], undefined, undefined, undefined, [cellType])
          expect(screen.getByText('Loading the version…')).toBeTruthy()
          expect(screen.queryByRole('combobox', { name: 'Cell type source' })).toBeNull()
          expect(screen.queryByRole('button', { name: /back to auto/ })).toBeNull()
          expect(screen.queryByRole('button', { name: 'Edit JSON' })).toBeNull()
          cleanup()
        }
        expect(setBinding).not.toHaveBeenCalled()
        expect(getValueMap).not.toHaveBeenCalled()
      })

      it("a draft's tabs show the stores error instead of editing the live store", async () => {
        vi.mocked(listStores).mockResolvedValue({ error: 'stores unreachable' })
        renderAt('/admin/datasets/alpha?store=b&tab=fields', [live()], undefined, undefined, undefined, [cellType])
        expect(await screen.findByText('stores unreachable')).toBeTruthy()
        expect(screen.getByText('Could not load the versions')).toBeTruthy()
        expect(screen.queryByRole('combobox', { name: 'Cell type source' })).toBeNull()
      })

      it('without ?store=, Fields shows the live store before the stores load', () => {
        vi.mocked(listStores).mockReturnValue(new Promise(() => {}))
        renderAt('/admin/datasets/alpha?tab=fields', [live()], undefined, undefined, undefined, [cellType])
        expect(screen.getByRole('combobox', { name: 'Cell type source' })).toBeTruthy()
        expect(screen.queryByText('Loading the version…')).toBeNull()
      })

      it('saving a link on a draft writes to the draft and reloads the stores', async () => {
        renderAt('/admin/datasets/alpha?store=b&tab=fields', [live()], undefined, undefined, undefined, [cellType])
        await screen.findByText(V2)
        const calls = vi.mocked(listStores).mock.calls.length
        fireEvent.click(screen.getByRole('button', { name: /back to auto/ }))
        await waitFor(() => expect(setBinding).toHaveBeenCalledWith('alpha', 'cell_type', { state: 'auto' }, 'b'))
        await waitFor(() => expect(vi.mocked(listStores).mock.calls.length).toBeGreaterThan(calls))
      })

      it('a link save whose reload fails says so, and still reloads the stores', async () => {
        const reload = vi.fn(() => Promise.reject(new Error('catalogue down')))
        renderAt('/admin/datasets/alpha?store=b&tab=fields', [live()], undefined, reload, undefined, [cellType])
        await screen.findByText(V2)
        const calls = vi.mocked(listStores).mock.calls.length
        fireEvent.click(screen.getByRole('button', { name: /back to auto/ }))
        expect(await screen.findByText('Saved, but reloading failed: catalogue down')).toBeTruthy()
        expect(vi.mocked(listStores).mock.calls.length).toBeGreaterThan(calls)
      })

      it("Ontology mapping reads the draft's values", async () => {
        renderAt('/admin/datasets/alpha?store=b&tab=ontology', [live()], undefined, undefined, undefined, [cellType])
        await screen.findByText(V2)
        await waitFor(() => expect(getValueMap).toHaveBeenCalledWith('alpha', 'b'))
        expect(getValueMap).not.toHaveBeenCalledWith('alpha', '')
      })

      it("the Overview edits the draft's default view; the live store still saves through the dataset", async () => {
        renderAt('/admin/datasets/alpha?store=b', [live()])
        await screen.findByText(V2)
        expect(screen.getByText('Default view').closest('.ant-card-head-title')?.textContent).toBe('Default viewVersion 2')
        expect(screen.getByText('None (viewer defaults)')).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
        fireEvent.change(screen.getByLabelText('Default view JSON'), { target: { value: '{"pointSize": 5}' } })
        fireEvent.click(screen.getByRole('button', { name: 'Save JSON' }))
        await waitFor(() => expect(saveStoreView).toHaveBeenCalledWith('alpha', 'b', { pointSize: 5 }))
        expect(updateDataset).not.toHaveBeenCalled()
        cleanup()
        vi.mocked(updateDataset).mockResolvedValue(live())
        renderAt('/admin/datasets/alpha?tab=config', [live()])
        await screen.findByText('1 · b.zarr')
        expect(screen.getByText(/"pointSize": 2/)).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
        fireEvent.change(screen.getByLabelText('Default view JSON'), { target: { value: '{"pointSize": 5}' } })
        fireEvent.click(screen.getByRole('button', { name: 'Save JSON' }))
        await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { default_view: { pointSize: 5 } }))
        expect(saveStoreView).toHaveBeenCalledTimes(1)
      })
    })

    it('keeps the selected store when changing tabs', async () => {
      twoStores()
      renderAt('/admin/datasets/alpha?store=b', [dataset({ metadata: metadata() })])
      await screen.findByRole('button', { name: 'Compare with live' })
      fireEvent.click(screen.getByRole('tab', { name: 'Field mapping' }))
      expect(await screen.findByText(V2)).toBeTruthy()
    })
  })

  it('removing a dataset, at the foot of Versions, needs its slug typed', async () => {
    vi.mocked(deleteDataset).mockResolvedValue(undefined)
    const reload = vi.fn(async () => {})
    renderAt('/admin/datasets/alpha?tab=stores', [dataset({ metadata: metadata() })], () => {}, reload)
    fireEvent.click(await screen.findByRole('button', { name: 'Remove dataset…' }))
    const dialog = await screen.findByRole('dialog')
    const remove = within(dialog).getByRole('button', { name: 'Remove' }) as HTMLButtonElement
    expect(remove.disabled).toBe(true)
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'alph' } })
    expect(remove.disabled).toBe(true)
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'alpha' } })
    expect(remove.disabled).toBe(false)
    fireEvent.click(remove)
    await screen.findByText('dataset list')
    expect(deleteDataset).toHaveBeenCalledWith('alpha')
    expect(reload).toHaveBeenCalled()
  })

  it('the remove card says every version goes and files are kept', async () => {
    renderAt('/admin/datasets/alpha?tab=stores', [dataset({ metadata: metadata() })])
    expect(await screen.findByText('Removes this dataset and all its versions from the catalogue. Files in the datasource are not touched.')).toBeTruthy()
    cleanup()
    renderAt('/admin/datasets/alpha', [dataset({ metadata: metadata() })])
    expect(screen.queryByRole('button', { name: 'Remove dataset…' })).toBeNull()
  })

  it('header has no edit controls; the collection link stays in the trail', () => {
    renderAt('/admin/datasets/alpha', [dataset({ collection_id: 'c1', metadata: metadata() })])
    const header = screen.getByTestId('dataset-header')
    for (const name of ['Edit', 'Edit name', 'Change collection', 'Edit description', 'Add a description']) {
      expect(within(header).queryByRole('button', { name })).toBeNull()
    }
    expect(within(header).getByRole('link', { name: 'Coll One' }).getAttribute('href')).toBe('/admin/collections/coll-one')
  })
})
