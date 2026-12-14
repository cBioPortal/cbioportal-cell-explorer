import { beforeEach, describe, expect, it, vi } from 'vitest'

const { GET, POST, PUT, DELETE } = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PUT: vi.fn(), DELETE: vi.fn() }))
vi.mock('../../api', () => ({ api: { GET, POST, PUT, DELETE } }))

import { createRole, deleteRole, listRoles, updateRole } from './rolesApi'

beforeEach(() => vi.clearAllMocks())

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } })

describe('rolesApi', () => {
  it('listRoles GETs /api/admin/roles and unwraps roles', async () => {
    GET.mockResolvedValue(ok({ roles: [{ name: 'a' }] }))
    expect(await listRoles()).toEqual([{ name: 'a' }])
    expect(GET).toHaveBeenCalledWith('/api/admin/roles')
  })

  it('createRole POSTs name and description', async () => {
    POST.mockResolvedValue(ok({ name: 'lab' }))
    await createRole('lab', 'Lab')
    expect(POST).toHaveBeenCalledWith('/api/admin/roles', { body: { name: 'lab', description: 'Lab' } })
  })

  it('updateRole PUTs the description to the named path', async () => {
    PUT.mockResolvedValue(ok({ name: 'lab' }))
    await updateRole('lab', 'x')
    expect(PUT).toHaveBeenCalledWith('/api/admin/roles/{name}', { params: { path: { name: 'lab' } }, body: { description: 'x' } })
  })

  it('deleteRole passes the name as a path param', async () => {
    DELETE.mockResolvedValue({ response: { ok: true, status: 204 } })
    await deleteRole('realm/role x')
    expect(DELETE).toHaveBeenCalledWith('/api/admin/roles/{name}', { params: { path: { name: 'realm/role x' } } })
  })

  it('surfaces a 409 detail as the error message', async () => {
    DELETE.mockResolvedValue({ error: { detail: 'held by 2 user(s)' }, response: { ok: false, status: 409 } })
    await expect(deleteRole('lab')).rejects.toThrow('held by 2 user(s)')
  })
})
