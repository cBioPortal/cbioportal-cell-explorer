import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminUsers from './AdminUsers'
import { listUsers } from './usersApi'

vi.mock('./usersApi', () => ({ listUsers: vi.fn() }))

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

const user = (o: Record<string, unknown>) => ({
  id: 'id-1',
  name: 'Ann Lee',
  email: 'ann@example.org',
  provider_sub: 'sub-1',
  roles: ['admin', 'lab'],
  provider_roles: ['admin', 'lab'],
  app_roles: ['admin'],
  last_seen_at: new Date().toISOString().replace('Z', ''),
  disabled_at: null,
  ...o,
})

beforeEach(() => {
  vi.mocked(listUsers).mockResolvedValue({
    users: [user({}), user({ id: 'id-2', name: null, email: null, provider_sub: 'kc|nameless', roles: [], provider_roles: [], app_roles: [], disabled_at: '2026-12-01T00:00:00' })],
    total: 2,
  } as never)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderPage() {
  render(<MemoryRouter><AdminUsers /></MemoryRouter>)
}

describe('AdminUsers', () => {
  it('renders rows and falls back to provider_sub when there is no name', async () => {
    renderPage()
    expect(await screen.findByText('Ann Lee')).toBeTruthy()
    expect(screen.getByText('ann@example.org')).toBeTruthy()
    expect(screen.getByText('kc|nameless')).toBeTruthy()
    expect(screen.getByText('Disabled')).toBeTruthy()
  })

  it('marks each role with its source and shows a legend', async () => {
    renderPage()
    expect(await screen.findByLabelText('admin: provider role and app role')).toBeTruthy()
    expect(screen.getByLabelText('lab: provider role')).toBeTruthy()
    expect(screen.getByText('Provider role')).toBeTruthy()
    expect(screen.getByText('App role')).toBeTruthy()
  })

  it('searching calls listUsers with q', async () => {
    renderPage()
    await screen.findByText('Ann Lee')
    fireEvent.change(screen.getByPlaceholderText(/search/i), { target: { value: 'ann' } })
    await waitFor(() =>
      expect(vi.mocked(listUsers)).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'ann' })),
    )
  })

  it('the Disabled filter calls listUsers with disabled', async () => {
    renderPage()
    await screen.findByText('Ann Lee')
    fireEvent.click(screen.getByLabelText('Disabled only'))
    await waitFor(() =>
      expect(vi.mocked(listUsers)).toHaveBeenLastCalledWith(expect.objectContaining({ disabled: true })),
    )
  })

  it('a row links to the user page', async () => {
    renderPage()
    const link = await screen.findByRole('link', { name: 'Ann Lee' })
    expect(link.getAttribute('href')).toBe('/admin/users/id-1')
  })
})
