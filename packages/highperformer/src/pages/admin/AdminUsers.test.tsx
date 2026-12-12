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
  app_roles: ['admin'],
  last_seen_at: new Date().toISOString().replace('Z', ''),
  disabled_at: null,
  ...o,
})

beforeEach(() => {
  vi.mocked(listUsers).mockResolvedValue({
    users: [user({}), user({ id: 'id-2', name: null, email: null, provider_sub: 'kc|nameless', roles: [], app_roles: [], disabled_at: '2026-12-01T00:00:00' })],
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

  it('tags app roles differently from provider roles', async () => {
    renderPage()
    const app = (await screen.findByText('admin')).closest('.ant-tag')!
    const provider = screen.getByText('lab').closest('.ant-tag')!
    expect(app.className).toContain('ant-tag-blue')
    expect(provider.className).not.toContain('ant-tag-blue')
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
