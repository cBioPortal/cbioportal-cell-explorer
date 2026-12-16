import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminRoles from './AdminRoles'
import { ADMIN_NAV } from './adminNav'
import { createRole, deleteRole, listRoles, updateRole } from './rolesApi'

vi.mock('./rolesApi', () => ({ listRoles: vi.fn(), createRole: vi.fn(), updateRole: vi.fn(), deleteRole: vi.fn() }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})

const role = (o: Record<string, unknown>) => ({
  name: 'lab', description: 'Lab members', sources: ['app'], provider_seen_at: null, provider_last_seen_at: null,
  created_at: '2026-12-01T00:00:00', user_count: 3, datasets: ['ds-a', 'ds-b'],
  is_chat_role: false, delete_blocked_reason: null, ...o,
})

beforeEach(() => {
  vi.mocked(listRoles).mockResolvedValue([
    role({}),
    role({ name: 'kc-admin', sources: ['provider'], provider_last_seen_at: new Date(Date.now() - 3 * 3600 * 1000).toISOString(), description: null, user_count: 2, datasets: [], delete_blocked_reason: 'held by 2 user(s)' }),
  ] as never)
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

const renderPage = () => render(<MemoryRouter><AdminRoles /></MemoryRouter>)

describe('AdminRoles', () => {
  it('role names link to their page and unheld roles say so', async () => {
    vi.mocked(listRoles).mockResolvedValue([role({}), role({ name: '/ghost', user_count: 0, datasets: [] })] as never)
    renderPage()
    expect((await screen.findByRole('link', { name: 'lab' })).getAttribute('href')).toBe('/admin/roles/lab')
    expect(screen.getByRole('link', { name: '/ghost' }).getAttribute('href')).toBe('/admin/roles/%2Fghost')
    expect(screen.getByText('nobody holds this yet')).toBeTruthy()
  })

  it('lists roles with source, users, dataset links and description', async () => {
    renderPage()
    expect(await screen.findByText('lab')).toBeTruthy()
    expect(screen.getByText('Lab members')).toBeTruthy()
    expect(screen.getByText('App role')).toBeTruthy()
    expect(screen.getByText('Provider role')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'ds-a' }).getAttribute('href')).toBe('/admin/datasets/ds-a')
    expect(screen.getByText('3')).toBeTruthy()
  })

  it('shows both origins for a role that is provider and app, and when the provider last sent it', async () => {
    vi.mocked(listRoles).mockResolvedValue([
      role({ name: 'both', sources: ['provider', 'app'], provider_last_seen_at: new Date(Date.now() - 2 * 86400 * 1000).toISOString() }),
      role({ name: 'appy' }),
    ] as never)
    const { container } = renderPage()
    await screen.findByText('both')
    expect(screen.getByText('Provider role and app role')).toBeTruthy()
    expect(screen.getByText('App role')).toBeTruthy()
    expect(screen.getByText('Last sent by provider')).toBeTruthy()
    expect(screen.getByText('2d ago')).toBeTruthy()
    expect(screen.getByText('—', { selector: 'td' })).toBeTruthy()
    const row = screen.getByText('both').closest('tr')!
    expect(row.querySelector('[data-source="provider"]')).toBeTruthy()
    expect(row.querySelector('[data-source="app"]')).toBeTruthy()
    expect(container.querySelectorAll('tr').length).toBeGreaterThan(2)
  })

  it('creates a role and shows it', async () => {
    vi.mocked(createRole).mockResolvedValue(role({ name: 'newrole', description: 'N', datasets: [] }) as never)
    renderPage()
    await screen.findByText('lab')
    fireEvent.click(screen.getByRole('button', { name: /New role/ }))
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'newrole' } })
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'N' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(createRole).toHaveBeenCalledWith('newrole', 'N'))
    expect(await screen.findByText('newrole')).toBeTruthy()
  })

  it('shows a server error inline and keeps the form open', async () => {
    vi.mocked(createRole).mockRejectedValue(new Error('Role already exists'))
    renderPage()
    await screen.findByText('lab')
    fireEvent.click(screen.getByRole('button', { name: /New role/ }))
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'lab' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    expect(await screen.findByText('Role already exists')).toBeTruthy()
    expect(screen.getByLabelText('Name')).toBeTruthy()
  })

  it('edits a description inline', async () => {
    vi.mocked(updateRole).mockResolvedValue(role({ description: 'Changed' }) as never)
    renderPage()
    await screen.findByText('lab')
    fireEvent.click(screen.getAllByRole('button', { name: /edit/i })[0])
    const box = (await screen.findAllByDisplayValue('Lab members'))[0]
    fireEvent.change(box, { target: { value: 'Changed' } })
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter', keyCode: 13 })
    fireEvent.keyUp(box, { key: 'Enter', code: 'Enter', keyCode: 13 })
    await waitFor(() => expect(updateRole).toHaveBeenCalledWith('lab', 'Changed'))
    expect(await screen.findByText('Changed')).toBeTruthy()
  })

  it('disables Delete with the blocked reason; unblocked Delete confirms then removes', async () => {
    vi.mocked(deleteRole).mockResolvedValue(undefined)
    renderPage()
    await screen.findByText('lab')
    const buttons = screen.getAllByRole('button', { name: 'Delete' })
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(true)
    fireEvent.mouseOver(buttons[1].parentElement as HTMLElement)
    expect(await screen.findByText('held by 2 user(s)')).toBeTruthy()
    fireEvent.click(buttons[0])
    await screen.findByText('Delete role lab?')
    fireEvent.click(document.querySelector('.ant-popover .ant-btn-primary') as HTMLElement)
    await waitFor(() => expect(deleteRole).toHaveBeenCalledWith('lab'))
    await waitFor(() => expect(screen.queryByText('Lab members')).toBeNull())
  })

  it('clears an earlier error once a later change succeeds', async () => {
    vi.mocked(deleteRole).mockRejectedValueOnce(new Error('Role is in use')).mockResolvedValueOnce(undefined)
    renderPage()
    await screen.findByText('lab')
    const confirmDelete = async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
      await screen.findByText('Delete role lab?')
      fireEvent.click(document.querySelector('.ant-popover:not(.ant-popover-hidden) .ant-btn-primary') as HTMLElement)
    }
    await confirmDelete()
    expect(await screen.findByText('Role is in use')).toBeTruthy()
    await confirmDelete()
    await waitFor(() => expect(deleteRole).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByText('Role is in use')).toBeNull())
  })
})

describe('admin nav', () => {
  it('groups Catalogue, Access, then System, with Roles after Users', () => {
    expect(ADMIN_NAV.map((i) => [i.group, i.key])).toEqual([
      ['Catalogue', 'datasets'],
      ['Catalogue', 'collections'],
      ['Catalogue', 'fields'],
      ['Catalogue', 'ontology-mapping'],
      ['Access', 'users'],
      ['Access', 'roles'],
      ['System', 'reference-data'],
      ['System', 'datasources'],
      ['System', 'logs'],
    ])
  })
})
