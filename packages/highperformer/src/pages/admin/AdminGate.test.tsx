import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getMock = vi.hoisted(() => vi.fn())
vi.mock('../../api', () => ({ api: { GET: getMock } }))

import AdminLayout from './AdminLayout'
import useAppStore from '../../store/useAppStore'

function renderAdmin() {
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<div>page body</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

const ok = (key: string) => ({ data: { [key]: [] }, response: { status: 200 } })

function mockByPath(overrides: Record<string, unknown> = {}) {
  getMock.mockImplementation(async (path: string) => {
    if (path in overrides) return overrides[path]
    const key = path.split('/').pop() === 'definitions' ? 'facets' : path.split('/').pop()!
    return ok(key)
  })
}

const user = (roles: string[]) => ({ sub: 'u', name: 'U', email: 'u@x.org', roles, via_mcp: false, role_sources: {} })

describe('AdminGate', () => {
  beforeEach(() => {
    getMock.mockReset()
    useAppStore.setState({ ...useAppStore.getInitialState(), authChecked: true, user: null })
  })
  afterEach(cleanup)

  it('sign-in disabled deployment shows not configured instead of spinning', () => {
    useAppStore.setState({ authChecked: false, backendProbed: true, backendInfo: { auth_enabled: false } as never })
    renderAdmin()
    expect(screen.getByText('Admin is not configured on this deployment')).toBeTruthy()
    expect(getMock).not.toHaveBeenCalled()
  })

  it('renders inside the app shell with admin nav', () => {
    renderAdmin()
    expect(screen.getByText('Admin')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Datasets/ }).getAttribute('href')).toBe('/admin')
    expect(screen.getByRole('link', { name: /Fields/ }).getAttribute('href')).toBe('/admin/fields')
    expect(screen.getByRole('link', { name: /Back to Cell Explorer/ }).getAttribute('href')).toBe('/')
  })

  it('signed out shows the sign-in message and makes no admin calls', () => {
    renderAdmin()
    expect(screen.getByText(/Sign in with an admin account/)).toBeTruthy()
    expect(getMock).not.toHaveBeenCalled()
  })

  it('non-admin shows access required and makes no admin calls', () => {
    useAppStore.setState({ user: user(['viewer']) })
    renderAdmin()
    expect(screen.getByText(/Admin access required/)).toBeTruthy()
    expect(getMock).not.toHaveBeenCalled()
  })

  it('501 shows not configured', async () => {
    useAppStore.setState({ user: user(['admin']) })
    mockByPath({ '/api/admin/datasets': { response: { status: 501 } } })
    renderAdmin()
    expect(await screen.findByText('Admin is not configured on this deployment')).toBeTruthy()
  })

  it('403 shows access required', async () => {
    useAppStore.setState({ user: user(['admin']) })
    mockByPath({ '/api/admin/datasets': { response: { status: 403 } } })
    renderAdmin()
    expect(await screen.findByText(/Admin access required/)).toBeTruthy()
  })

  it('admin with OK responses renders children', async () => {
    useAppStore.setState({ user: user(['admin']) })
    mockByPath()
    renderAdmin()
    await waitFor(() => expect(screen.getByText('page body')).toBeTruthy())
    expect(getMock).toHaveBeenCalledTimes(5)
  })
})
