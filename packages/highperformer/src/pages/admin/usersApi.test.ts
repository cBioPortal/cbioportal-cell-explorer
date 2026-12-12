import { beforeEach, describe, expect, it, vi } from 'vitest'

const { GET, POST, PUT } = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PUT: vi.fn() }))
vi.mock('../../api', () => ({ api: { GET, POST, PUT } }))

import { getUser, grantableRoles, setUserDisabled, setUserRoles } from './usersApi'

beforeEach(() => vi.clearAllMocks())

const failure = (status: number, error: unknown) => ({
  data: undefined,
  error,
  response: { ok: false, status },
})

describe('usersApi errors', () => {
  it('uses a string detail as the message', async () => {
    PUT.mockResolvedValue(failure(422, { detail: 'You cannot remove your own admin role' }))
    await expect(setUserRoles('u1', [])).rejects.toThrow('You cannot remove your own admin role')
  })

  it('joins the msgs of a 422 validation list', async () => {
    GET.mockResolvedValue(
      failure(422, { detail: [{ loc: ['path', 'user_id'], msg: 'bad uuid', type: 'x' }, { loc: [], msg: 'second', type: 'y' }] }),
    )
    await expect(getUser('nope')).rejects.toThrow('bad uuid; second')
  })

  it('falls back when there is no body', async () => {
    GET.mockResolvedValue(failure(500, undefined))
    await expect(grantableRoles()).rejects.toThrow('Request failed (500)')
  })
})

describe('setUserDisabled', () => {
  it('posts to /disable when disabling and /enable when enabling', async () => {
    POST.mockResolvedValue({ data: { id: 'u1' }, response: { ok: true, status: 200 } })
    await setUserDisabled('u1', true)
    expect(POST).toHaveBeenLastCalledWith('/api/admin/users/{user_id}/disable', { params: { path: { user_id: 'u1' } } })
    await setUserDisabled('u1', false)
    expect(POST).toHaveBeenLastCalledWith('/api/admin/users/{user_id}/enable', { params: { path: { user_id: 'u1' } } })
  })
})
