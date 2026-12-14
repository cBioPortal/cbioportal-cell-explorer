import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminRole from './AdminRole'
import { listRoles } from './rolesApi'
import { updateDataset } from './saveDataset'
import type { AdminDataset } from './types'
import { AdminDataContext, type AdminData } from './useAdminData'
import { listUsers, setUserRoles } from './usersApi'

vi.mock('./rolesApi', () => ({ listRoles: vi.fn() }))
vi.mock('./usersApi', async (orig) => ({ ...(await orig<object>()), listUsers: vi.fn(), setUserRoles: vi.fn() }))
vi.mock('./saveDataset', async (orig) => ({ ...(await orig<object>()), updateDataset: vi.fn() }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})

const NAME = '/teamlabs'
const role = (o: Record<string, unknown> = {}) => ({
  name: NAME, description: null, sources: ['app'], provider_seen_at: null, provider_last_seen_at: null,
  created_at: '2026-12-01T00:00:00', user_count: 1, datasets: ['beta-slug'], is_chat_role: false, delete_blocked_reason: null, ...o,
})
const user = (o: Record<string, unknown>) => ({
  id: 'u1', name: 'Pat Doe', email: 'pat@example.org', kind: 'person', provider_sub: 's', roles: [],
  provider_roles: [], app_roles: [], last_seen_at: '2026-12-01T00:00:00', disabled_at: null, ...o,
})
const ds = (slug: string, o: Partial<AdminDataset>) =>
  ({ id: slug, slug, name: slug.toUpperCase(), collection_id: null, is_public: false, required_roles: [], ...o }) as AdminDataset

let members: ReturnType<typeof user>[] = []
beforeEach(() => {
  members = []
  vi.mocked(listRoles).mockResolvedValue([role()] as never)
  vi.mocked(listUsers).mockImplementation(async (p = {}) =>
    (p.role ? { users: members, total: members.length } : { users: [user({ id: 'u9', name: 'Jo New', app_roles: ['lab'] })], total: 1 }) as never,
  )
  vi.mocked(setUserRoles).mockResolvedValue({ roles: [] } as never)
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

const replaceDataset = vi.fn()
function renderPage() {
  const value = {
    status: 'ready',
    reload: async () => {},
    replaceDataset,
    saving: new Set<string>(),
    setSaving: () => {},
    datasets: [ds('beta-slug', { required_roles: [NAME] }), ds('delta', {}), ds('alpha', { is_public: true })],
    collections: [],
    datasources: [],
    fields: [],
    filters: [],
  } as unknown as AdminData
  render(
    <MemoryRouter initialEntries={[`/admin/roles/${encodeURIComponent(NAME)}`]}>
      <AdminDataContext.Provider value={value}>
        <Routes>
          <Route path="/admin/roles/:name" element={<AdminRole />} />
        </Routes>
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

const pop = () =>
  waitFor(() => {
    const el = document.querySelector('.ant-popconfirm') as HTMLElement | null
    if (!el) throw new Error('no confirm')
    return el
  })

describe('AdminRole', () => {
  it('loads the role named in the URL, slashes included', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: NAME })).toBeTruthy()
    await waitFor(() => expect(listUsers).toHaveBeenCalledWith({ role: NAME, limit: 200 }))
  })

  it('lists and edits the datasets it opens', async () => {
    vi.mocked(updateDataset).mockResolvedValue(ds('beta-slug', {}))
    renderPage()
    const card = (await screen.findByText('Datasets it opens')).closest('.ant-card') as HTMLElement
    expect(within(card).getByRole('link', { name: 'BETA-SLUG' })).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: 'Remove' }))
    fireEvent.click(within(await pop()).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('beta-slug', { required_roles: [] }))
    fireEvent.mouseDown(within(card).getByLabelText('Add to a private dataset'))
    expect(screen.queryByTitle('ALPHA')).toBeNull()
    fireEvent.click(await screen.findByTitle('DELTA'))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('delta', { required_roles: [NAME] }))
  })

  it('provider members are read-only', async () => {
    members = [user({ provider_roles: [NAME], roles: [NAME] })]
    renderPage()
    const row = (await screen.findByText('Pat Doe')).closest('tr') as HTMLElement
    expect(within(row).getByText('as sent by the provider')).toBeTruthy()
    expect(within(row).queryByRole('button', { name: 'Remove' })).toBeNull()
  })

  it('removing an app member keeps their other app roles', async () => {
    members = [user({ app_roles: [NAME, 'lab'], roles: [NAME, 'lab'] })]
    renderPage()
    const row = (await screen.findByText('Pat Doe')).closest('tr') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Remove' }))
    fireEvent.click(within(await pop()).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(setUserRoles).toHaveBeenCalledWith('u1', ['lab']))
  })

  it('a role nobody holds says so', async () => {
    vi.mocked(listRoles).mockResolvedValue([role({ user_count: 0 })] as never)
    renderPage()
    expect(await screen.findByText('Nobody holds this yet.')).toBeTruthy()
  })

  it('a provider-only role offers no Add member', async () => {
    vi.mocked(listRoles).mockResolvedValue([role({ sources: ['provider'] })] as never)
    renderPage()
    await screen.findByRole('heading', { name: NAME })
    await waitFor(() => expect(listUsers).toHaveBeenCalled())
    expect(screen.queryByLabelText('Add member')).toBeNull()
  })

  it('an app role adds a member by search', async () => {
    renderPage()
    const add = await screen.findByLabelText('Add member')
    fireEvent.change(add, { target: { value: 'jo' } })
    await waitFor(() => expect(listUsers).toHaveBeenCalledWith({ q: 'jo', limit: 20 }))
    fireEvent.click(await screen.findByTitle('Jo New'))
    await waitFor(() => expect(setUserRoles).toHaveBeenCalledWith('u9', ['lab', NAME]))
  })
})
