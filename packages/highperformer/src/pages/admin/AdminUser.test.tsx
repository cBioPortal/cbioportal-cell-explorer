import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import useAppStore from '../../store/useAppStore'
import AdminUser from './AdminUser'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset } from './types'
import { getUser, getUserAccess, grantableRoles, revokeUserMcp, setUserDisabled, setUserRoles } from './usersApi'

vi.mock('./usersApi', () => ({
  getUser: vi.fn(),
  getUserAccess: vi.fn(),
  grantableRoles: vi.fn(),
  setUserRoles: vi.fn(),
  setUserDisabled: vi.fn(),
  revokeUserMcp: vi.fn(),
}))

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

const detail = (o: Record<string, unknown> = {}) => ({
  id: 'u1',
  name: 'Ann Lee',
  email: 'ann@example.org',
  provider_sub: 'sub-1',
  issuer: 'https://kc.example.org/realms/lab',
  roles: ['admin', 'lab'],
  app_roles: ['admin'],
  last_seen_at: '2026-12-10T00:00:00',
  disabled_at: null,
  provider_roles: ['lab'],
  provider_roles_seen_at: new Date(Date.now() - 3 * 3600_000).toISOString().replace('Z', ''),
  first_seen_at: '2026-12-01T00:00:00',
  app_grants: [{ role: 'admin', granted_by: 'root@example.org', granted_at: '2026-12-02T00:00:00' }],
  mcp_grants: [],
  audit: [
    { id: 'a1', at: '2026-12-09T00:00:00', actor_user_id: null, actor_label: 'ADMIN_API_KEY', action: 'grant_role', target_user_id: 'u1', detail: { role: 'admin' } },
    { id: 'a2', at: '2026-12-09T01:00:00', actor_user_id: 'x', actor_label: 'root@example.org', action: 'revoke_mcp_grants', target_user_id: 'u1', detail: { revoked: 2 } },
  ],
  ...o,
})

const report = {
  user: { id: 'u1', status: 'active', roles: ['admin', 'lab'], role_sources: {}, provider_roles_seen_at: null },
  datasets: [
    { slug: 'a', name: 'Coll One - Alpha', allowed: true, reason: 'Public dataset' },
    { slug: 'b', name: 'Beta', allowed: false, reason: 'Needs role: secret' },
    { slug: 'gone', name: 'Ghost', allowed: true, reason: 'Public dataset' },
  ],
  chat: { allowed: true, reason: 'Has role: lab' },
}

const ds = (slug: string, name: string, collection_id: string | null) =>
  ({ id: slug, slug, name, collection_id, is_public: true, required_roles: [] }) as unknown as AdminDataset

function renderPage(url = '/admin/users/u1') {
  const value = {
    status: 'ready',
    datasets: [ds('a', 'Coll One - Alpha', 'c1'), ds('b', 'Beta', null)],
    collections: [{ id: 'c1', name: 'Coll One' }],
    datasources: [],
  } as unknown as AdminData
  render(
    <MemoryRouter initialEntries={[url]}>
      <AdminDataContext.Provider value={value}>
        <Routes>
          <Route
            path="/admin/users/:id"
            element={
              <>
                <Link to="/admin/users/b">go-b</Link>
                <AdminUser />
              </>
            }
          />
        </Routes>
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  useAppStore.setState({ backendInfo: { chat_enabled: true } as never })
  vi.mocked(getUser).mockResolvedValue(detail() as never)
  vi.mocked(getUserAccess).mockResolvedValue(report as never)
  vi.mocked(grantableRoles).mockResolvedValue(['admin', 'lab', 'curator'])
  vi.mocked(setUserRoles).mockResolvedValue({ roles: ['admin', 'curator'] } as never)
  vi.mocked(setUserDisabled).mockResolvedValue(detail({ disabled_at: '2026-12-12T00:00:00' }) as never)
  vi.mocked(revokeUserMcp).mockResolvedValue({ revoked: 1 } as never)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const grant = { id: 'g1', client_id: 'claude-desktop', created_at: '2026-12-05T00:00:00', expires_at: '2026-12-20T00:00:00' }

describe('AdminUser', () => {
  it('shows the header, back link and tabs', async () => {
    renderPage()
    expect(await screen.findByText('Ann Lee')).toBeTruthy()
    expect(screen.getByText('ann@example.org')).toBeTruthy()
    expect(screen.getByText('https://kc.example.org/realms/lab')).toBeTruthy()
    expect(screen.getByText('sub-1')).toBeTruthy()
    expect(screen.getByText('Active')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Users/ }).getAttribute('href')).toBe('/admin/users')
    for (const t of ['Roles', 'Access', 'MCP', 'History']) expect(screen.getByRole('tab', { name: t })).toBeTruthy()
  })

  it('shows provider roles read-only and app roles editable', async () => {
    renderPage()
    expect(await screen.findByText(/from the identity provider, as of 3h ago/)).toBeTruthy()
    const provider = screen.getByTestId('provider-roles')
    expect(within(provider).getByLabelText('lab: provider role')).toBeTruthy()
    expect(screen.getByRole('combobox')).toBeTruthy()
  })

  it('saves roles and shows the delay note', async () => {
    renderPage()
    await screen.findByText('Ann Lee')
    fireEvent.mouseDown(screen.getByRole('combobox'))
    fireEvent.click(await screen.findByTitle('curator'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(setUserRoles).toHaveBeenCalledWith('u1', ['admin', 'curator']))
    expect(await screen.findByText(/takes effect within about 10 seconds/)).toBeTruthy()
  })

  it('shows an API error inline and keeps the form', async () => {
    vi.mocked(setUserRoles).mockRejectedValue(new Error("You can't remove your own admin role"))
    renderPage()
    await screen.findByText('Ann Lee')
    fireEvent.mouseDown(screen.getByRole('combobox'))
    fireEvent.click(await screen.findByTitle('curator'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText("You can't remove your own admin role")).toBeTruthy()
    expect(screen.queryByText(/takes effect within/)).toBeNull()
  })

  it('confirms before disabling, mentioning MCP', async () => {
    renderPage()
    await screen.findByText('Ann Lee')
    fireEvent.click(screen.getByRole('button', { name: 'Disable' }))
    expect(await screen.findByText(/MCP access will be revoked/)).toBeTruthy()
    expect(setUserDisabled).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Disable' }))
    await waitFor(() => expect(setUserDisabled).toHaveBeenCalledWith('u1', true))
    expect(await screen.findByText('Disabled')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enable' })).toBeTruthy()
    expect(screen.getByText(/takes effect within about 10 seconds/)).toBeTruthy()
  })

  it('enables without confirming and shows the delay note', async () => {
    vi.mocked(getUser).mockResolvedValue(detail({ disabled_at: '2026-12-11T00:00:00' }) as never)
    vi.mocked(setUserDisabled).mockResolvedValue(detail() as never)
    renderPage()
    await screen.findByText('Disabled')
    expect(screen.queryByText(/takes effect within/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Enable' }))
    await waitFor(() => expect(setUserDisabled).toHaveBeenCalledWith('u1', false))
    expect(await screen.findByText('Active')).toBeTruthy()
    expect(screen.getByText(/takes effect within about 10 seconds/)).toBeTruthy()
  })

  it('shows the chat verdict and datasets under collections', async () => {
    renderPage('/admin/users/u1?tab=access')
    expect(await screen.findByText('Has role: lab')).toBeTruthy()
    expect(await screen.findByText('Coll One · 1 dataset')).toBeTruthy()
    expect(screen.getByText('Alpha')).toBeTruthy()
    expect(screen.getByText('Public dataset', { selector: 'tr[data-row-key="a"] *' })).toBeTruthy()
    expect(screen.getByText('Needs role: secret')).toBeTruthy()
    expect(screen.getByText('Denied')).toBeTruthy()
    // A dataset missing from the admin list still shows up.
    expect(screen.getByText('Ghost')).toBeTruthy()
    expect(screen.getByText(/No collection/)).toBeTruthy()
  })

  it("says chat isn't enabled when the site has chat off", async () => {
    useAppStore.setState({ backendInfo: { chat_enabled: false } as never })
    renderPage('/admin/users/u1?tab=access')
    expect(await screen.findByText("Chat isn't enabled on this site")).toBeTruthy()
    expect(screen.queryByText('Has role: lab')).toBeNull()
  })

  it('disables Revoke MCP access when there are no grants', async () => {
    renderPage('/admin/users/u1?tab=mcp')
    const btn = await screen.findByRole('button', { name: 'Revoke MCP access' })
    expect((btn as HTMLButtonElement).disabled).toBe(true)
  })

  it('revokes MCP access after confirming and refreshes', async () => {
    vi.mocked(getUser)
      .mockResolvedValueOnce(detail({ mcp_grants: [grant] }) as never)
      .mockResolvedValue(detail({ mcp_grants: [] }) as never)
    renderPage('/admin/users/u1?tab=mcp')
    expect(await screen.findByText('claude-desktop')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Revoke MCP access' }))
    expect(revokeUserMcp).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }))
    await waitFor(() => expect(revokeUserMcp).toHaveBeenCalledWith('u1'))
    await waitFor(() => expect(screen.queryByText('claude-desktop')).toBeNull())
  })

  it('lists history entries', async () => {
    renderPage('/admin/users/u1?tab=history')
    expect(await screen.findByText('ADMIN_API_KEY')).toBeTruthy()
    expect(screen.getByText('root@example.org')).toBeTruthy()
    expect(screen.getByText('grant_role')).toBeTruthy()
    expect(screen.getByText('admin', { selector: 'td' })).toBeTruthy()
    expect(screen.getByText('2', { selector: 'td' })).toBeTruthy()
  })

  it('shows the access report error instead of loading forever', async () => {
    vi.mocked(getUserAccess).mockRejectedValue(new Error('boom'))
    renderPage('/admin/users/u1?tab=access')
    expect(await screen.findByText('boom')).toBeTruthy()
    expect(screen.queryByText('Loading access…')).toBeNull()
    expect(screen.getByText('Ann Lee')).toBeTruthy()
  })

  it("ignores a previous user's late load after switching users", async () => {
    let resolveA!: (v: never) => void
    vi.mocked(getUser).mockImplementation(((id: string) =>
      id === 'a' ? new Promise((r) => (resolveA = r as never)) : Promise.resolve(detail({ id: 'b', name: 'Bob Roe' }))) as never)
    renderPage('/admin/users/a')
    fireEvent.click(screen.getByText('go-b'))
    expect(await screen.findByText('Bob Roe')).toBeTruthy()
    resolveA(detail({ id: 'a', name: 'Ann Lee' }) as never)
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.getByText('Bob Roe')).toBeTruthy()
    expect(screen.queryByText('Ann Lee')).toBeNull()
  })

  it("ignores a previous user's late disable result and errors after switching", async () => {
    let rejectDisable!: (e: Error) => void
    vi.mocked(getUser).mockImplementation(((id: string) =>
      Promise.resolve(id === 'b' ? detail({ id: 'b', name: 'Bob Roe' }) : detail())) as never)
    vi.mocked(setUserDisabled).mockImplementation((() => new Promise((_, rej) => (rejectDisable = rej))) as never)
    renderPage('/admin/users/u1')
    await screen.findByText('Ann Lee')
    fireEvent.click(screen.getByRole('button', { name: 'Disable' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Disable' }))
    fireEvent.click(screen.getByText('go-b'))
    expect(await screen.findByText('Bob Roe')).toBeTruthy()
    rejectDisable(new Error('late failure'))
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByText('late failure')).toBeNull()
    expect(screen.getByText('Bob Roe')).toBeTruthy()
  })

  it('shows an error when the user cannot be loaded', async () => {
    vi.mocked(getUser).mockRejectedValue(new Error('User not found'))
    renderPage()
    expect(await screen.findByText('User not found')).toBeTruthy()
  })

  it('shows the provider line for a person', async () => {
    renderPage()
    const line = await screen.findByTestId('provider-line')
    expect(line.textContent).toContain('https://kc.example.org/realms/lab')
    expect(line.textContent).toContain('sub-1')
  })

  it('service account hides the provider line', async () => {
    vi.mocked(getUser).mockResolvedValue(
      detail({ kind: 'service', issuer: null, provider_sub: null, name: 'ci-bot' }) as never,
    )
    renderPage()
    expect(await screen.findByText('Service account')).toBeTruthy()
    expect(screen.queryByTestId('provider-line')).toBeNull()
  })
})
