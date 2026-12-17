import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { addStore, deleteStore, preflightStore, refreshStore, type AdminStore } from './storesApi'
import StoresTab from './tabs/StoresTab'
import type { AdminDatasource, AdminField, FieldBinding } from './types'

vi.mock('./storesApi', () => ({
  addStore: vi.fn(),
  deleteStore: vi.fn(),
  refreshStore: vi.fn(),
  listStores: vi.fn(),
  preflightStore: vi.fn(),
  activateStore: vi.fn(),
}))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const datasources = [
  { id: 'src', name: 'Main', base_url: 'https://a' },
  { id: 'src2', name: 'Other', base_url: 'https://b' },
] as AdminDatasource[]

const store = (o: Partial<AdminStore>): AdminStore => ({
  id: 's', datasource_id: 'src', path: 'p.zarr', label: null, version: 2, is_active: false, last_live_at: null,
  created_at: '2026-12-01T00:00:00Z', metadata: null, explorable_problems: [], descriptors: null, bindings: [], default_view: null, ...o,
})
const active = store({ id: 'a', path: 'active.zarr', version: 1, is_active: true, last_live_at: '2026-12-01T00:00:00Z', metadata: { status: 'ok', last_harvested_at: '2026-12-01T00:00:00Z' } as unknown as AdminStore['metadata'] })
const inactive = store({ id: 'b', path: 'new.zarr', explorable_problems: ['X is missing', 'obs has no index'] })


const dataRows = () => screen.getAllByRole('row').filter((r) => r.querySelector('td'))


// Opens a row's actions menu ("⋯") and returns the menu that opened.
async function openActions(row: HTMLElement) {
  fireEvent.click(within(row).getByRole('button', { name: /^Actions for version/ }))
  return (await screen.findAllByRole('menu')).at(-1) as HTMLElement
}
const menuItems = async (row: HTMLElement) => within(await openActions(row)).getAllByRole('menuitem').map((m) => m.textContent)
const menuItem = async (row: HTMLElement, name: string) => within(await openActions(row)).getByRole('menuitem', { name })

describe('StoresTab', () => {
  it('renders the live store first, each row with its version and when it was last live', () => {
    const old = store({ id: 'old', path: 'old.zarr', version: 3, last_live_at: '2026-11-01T00:00:00Z', created_at: '2026-11-01T00:00:00Z' })
    render(<StoresTab slug="alpha" stores={[inactive, active, old]} datasources={datasources} onChanged={() => {}} />)
    const rows = dataRows()
    expect(rows[0].textContent).toContain('active.zarr')
    expect(within(rows[0]).getByText('1')).toBeTruthy()
    expect(within(rows[0]).getByText('Live')).toBeTruthy()
    expect(within(rows[0]).getByText('Now')).toBeTruthy()
    expect(within(rows[1]).queryByText('Live')).toBeNull()
    const lastLive = Array.from(screen.getAllByRole('columnheader')).findIndex((h) => h.textContent === 'Last live')
    expect(rows[2].querySelectorAll('td')[lastLive].textContent).toMatch(/ago$/)
    expect(rows[1].querySelectorAll('td')[lastLive].textContent).toBe('—')
    expect(screen.getByRole('columnheader', { name: 'Version' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Last live' })).toBeTruthy()
    expect(screen.queryByText(/^(Draft|Ready|Previous)$/)).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Stage' })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Status' })).toBeNull()
  })

  it('each row has one actions menu; the live row offers only Refresh metadata', async () => {
    render(<StoresTab slug="alpha" stores={[active, inactive]} datasources={datasources} onChanged={() => {}} onActivated={() => {}} />)
    const [a, b] = dataRows()
    for (const row of [a, b]) expect(within(row).getAllByRole('button').filter((x) => !/copy/i.test(x.getAttribute('aria-label') ?? ''))).toHaveLength(1)
    expect(within(a).queryByRole('button', { name: /Refresh|Make live|Delete/ })).toBeNull()
    expect(await menuItems(a)).toEqual(['Refresh metadata'])
    expect(await menuItems(b)).toEqual(['Refresh metadata', 'Make live', 'Delete…'])
  })

  it("names the explorable check by what it means: 'Opens in viewer'", () => {
    render(<StoresTab slug="alpha" stores={[active, inactive]} datasources={datasources} onChanged={() => {}} />)
    expect(screen.getByRole('columnheader', { name: 'Opens in viewer' })).toBeTruthy()
    expect(screen.queryByRole('columnheader', { name: 'Explorable' })).toBeNull()
  })

  it('shows explorable problems for a store', () => {
    render(<StoresTab slug="alpha" stores={[active, inactive]} datasources={datasources} onChanged={() => {}} />)
    const b = dataRows()[1]
    expect(b.textContent).toContain('X is missing')
    expect(b.textContent).toContain('obs has no index')
  })

  it('add store submits datasource path label', async () => {
    vi.mocked(addStore).mockResolvedValue({ data: inactive })
    const onChanged = vi.fn()
    render(<StoresTab slug="alpha" stores={[active]} datasources={datasources} onChanged={onChanged} />)
    fireEvent.change(screen.getByLabelText('Path'), { target: { value: 'new.zarr' } })
    fireEvent.change(screen.getByLabelText('Label'), { target: { value: 'v2' } })
    fireEvent.click(screen.getByRole('button', { name: /Add version/ }))
    await waitFor(() => expect(addStore).toHaveBeenCalledWith('alpha', { datasource_id: 'src', path: 'new.zarr', label: 'v2' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
  })

  it('shows the server error when adding fails', async () => {
    vi.mocked(addStore).mockResolvedValue({ error: 'Store already exists' })
    render(<StoresTab slug="alpha" stores={[active]} datasources={datasources} onChanged={() => {}} />)
    fireEvent.change(screen.getByLabelText('Path'), { target: { value: 'active.zarr' } })
    fireEvent.click(screen.getByRole('button', { name: /Add version/ }))
    expect(await screen.findByText('Store already exists')).toBeTruthy()
  })

  it('refresh calls the API then onChanged; row click selects', async () => {
    vi.mocked(refreshStore).mockResolvedValue({ data: inactive })
    const onChanged = vi.fn()
    const onSelect = vi.fn()
    render(<StoresTab slug="alpha" stores={[active, inactive]} datasources={datasources} onChanged={onChanged} onSelect={onSelect} />)
    const b = dataRows()[1]
    fireEvent.click(await menuItem(b, 'Refresh metadata'))
    await waitFor(() => expect(refreshStore).toHaveBeenCalledWith('alpha', 'b'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(onSelect).not.toHaveBeenCalled()
    fireEvent.click(b)
    expect(onSelect).toHaveBeenCalledWith('b')
  })

  it('copying the path does not select the store', () => {
    const onSelect = vi.fn()
    render(<StoresTab slug="alpha" stores={[active, inactive]} datasources={datasources} onChanged={() => {}} onSelect={onSelect} />)
    fireEvent.click(within(dataRows()[1]).getByRole('button', { name: /copy/i }))
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('delete asks for confirmation then deletes', async () => {
    vi.mocked(deleteStore).mockResolvedValue({ data: null })
    const onChanged = vi.fn()
    render(<StoresTab slug="alpha" stores={[active, inactive]} datasources={datasources} onChanged={onChanged} />)
    fireEvent.click(await menuItem(dataRows()[1], 'Delete…'))
    expect(deleteStore).not.toHaveBeenCalled()
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(deleteStore).toHaveBeenCalledWith('alpha', 'b'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
  })

  it('an inactive selected store shows the comparison', async () => {
    vi.mocked(preflightStore).mockResolvedValue({ data: { explorable_problems: [], warnings: ['Default colour column leiden is missing'] } })
    const m = (obsm: string[]) =>
      ({ n_obs: 10, n_vars: 5, obsm_keys: obsm, obs_columns: [], fetched_at: '2026-12-01T00:00:00Z', status: 'ok' }) as unknown as AdminStore['metadata']
    const a = { ...active, metadata: m(['X_umap']) }
    const b = { ...inactive, explorable_problems: [], metadata: m(['X_umap', 'X_pca']) }
    const { rerender } = render(
      <MemoryRouter>
        <StoresTab slug="alpha" stores={[a, b]} datasources={datasources} onChanged={() => {}} selected={b} fields={[]} onActivated={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.getByTestId('compare-title').textContent).toBe('Version 2 compared with Version 1')
    expect(screen.getByText('+ X_pca')).toBeTruthy()
    // Coloured as a diff: additions green.
    expect(screen.getByText('+ X_pca').className).toContain('success')
    const panel = screen.getByTestId('compare-title').closest('.ant-card') as HTMLElement
    // No server warnings and no Opens in viewer line: the table and the Make live confirm carry those.
    expect(within(panel).queryByText('Opens in viewer')).toBeNull()
    expect(within(panel).queryByText('Warnings')).toBeNull()
    expect(screen.queryByText('Default colour column leiden is missing')).toBeNull()
    expect(within(panel).queryByRole('button', { name: 'Make live' })).toBeNull()
    expect(await menuItems(screen.getByRole('button', { name: 'Actions for version 2' }).closest('tr') as HTMLElement)).toContain('Make live')
    expect(screen.queryByRole('link', { name: /Preview/ })).toBeNull()
    rerender(
      <MemoryRouter>
        <StoresTab slug="alpha" stores={[a, b]} datasources={datasources} onChanged={() => {}} selected={a} fields={[]} onActivated={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.queryByTestId('compare-title')).toBeNull()
  })

  it("the default view line reads the version's own view, and switched links come from each store's own links", async () => {
    vi.mocked(preflightStore).mockResolvedValue({ data: { explorable_problems: [], warnings: [] } })
    const m = { n_obs: 10, n_vars: 5, obsm_keys: [], obs_columns: [], fetched_at: '2026-12-01T00:00:00Z', status: 'ok' } as unknown as AdminStore['metadata']
    const link = (column: string): FieldBinding => ({ field: 'cell_type', state: 'column', column, constant: null, values: null, problem: null })
    const a = { ...active, metadata: m, default_view: { pointSize: 2 }, bindings: [link('ct')] }
    const b = { ...inactive, explorable_problems: [], metadata: m, default_view: null, bindings: [link('CellType')] }
    const fields = [{ key: 'cell_type', label: 'Cell type' }] as AdminField[]
    const ui = (x: AdminStore) => (
      <MemoryRouter>
        <StoresTab slug="alpha" stores={[a, x]} datasources={datasources} onChanged={() => {}} selected={x} fields={fields} onActivated={() => {}} />
      </MemoryRouter>
    )
    const { rerender } = render(ui(b))
    expect(screen.getByText('Cell type: ct → CellType')).toBeTruthy()
    expect(screen.getByText('None (viewer defaults)')).toBeTruthy()
    rerender(ui({ ...b, default_view: { pointSize: 4 } }))
    expect(screen.getByText('Custom')).toBeTruthy()
  })

  it('colours the columns as a diff: added green, removed red', () => {
    const m = (cols: string[]) =>
      ({ n_obs: 10, n_vars: 5, obsm_keys: [], obs_columns: cols.map((name) => ({ name, dtype: 'numeric' })), fetched_at: '2026-12-01T00:00:00Z', status: 'ok' }) as unknown as AdminStore['metadata']
    const a = { ...active, metadata: m(['score', 'old_score']) }
    const b = { ...inactive, explorable_problems: [], metadata: m(['score', 'new_score']) }
    render(
      <MemoryRouter>
        <StoresTab slug="alpha" stores={[a, b]} datasources={datasources} onChanged={() => {}} selected={b} fields={[]} onActivated={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.getByText('− old_score').className).toContain('danger')
    expect(screen.getByText('+ new_score').className).toContain('success')
    expect(screen.getByText('+ new_score').className).not.toContain('danger')
  })

  it('lists fields losing their source, a constant included', async () => {
    vi.mocked(preflightStore).mockResolvedValue({ data: { explorable_problems: [], warnings: [] } })
    const m = { n_obs: 10, n_vars: 5, obsm_keys: [], obs_columns: [], fetched_at: '2026-12-01T00:00:00Z', status: 'ok' } as unknown as AdminStore['metadata']
    const constant: FieldBinding = { field: 'organism', state: 'constant', column: null, constant: 'NCBITaxon:9606', values: null, problem: null }
    const a = { ...active, metadata: m, bindings: [constant] }
    const b = { ...inactive, explorable_problems: [], metadata: m, bindings: [] }
    const fields = [{ key: 'organism', label: 'Organism' }] as AdminField[]
    render(
      <MemoryRouter>
        <StoresTab slug="alpha" stores={[a, b]} datasources={datasources} onChanged={() => {}} selected={b} fields={fields} onActivated={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.getByText('Fields that would have no column assigned')).toBeTruthy()
    expect(screen.queryByText('Fields losing their column')).toBeNull()
    expect(screen.getByText("Organism: the constant 'NCBITaxon:9606'")).toBeTruthy()
  })

  it('asks before deleting a version, naming it', async () => {
    render(<StoresTab slug="alpha" stores={[active, inactive]} datasources={datasources} onChanged={() => {}} />)
    fireEvent.click(await menuItem(dataRows()[1], 'Delete…'))
    expect(await screen.findByText('Delete version 2?')).toBeTruthy()
  })
})
