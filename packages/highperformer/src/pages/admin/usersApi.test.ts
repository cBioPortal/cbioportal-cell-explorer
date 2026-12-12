import { beforeEach, describe, expect, it, vi } from 'vitest'

const { GET, POST, PUT } = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PUT: vi.fn() }))
vi.mock('../../api', () => ({ api: { GET, POST, PUT } }))

import { getUser, grantableRoles, setUserDisabled, setUserRoles } from './usersApi'

beforeEach(() => vi.clearAllMocks())

const failure = (status: number, error: unknown, requestId?: string) => ({
  data: undefined,
  error,
  response: {
    ok: false,
    status,
    headers: new Headers(requestId ? { 'X-Request-ID': requestId } : {}),
  },
})

describe('usersApi errors', () => {
  it('ends the message with the request ref when the server sent one', async () => {
    PUT.mockResolvedValue(failure(422, { detail: 'nope' }, 'r-abc123def456'))
    await expect(setUserRoles('u1', [])).rejects.toThrow('nope (ref r-abc123def456)')
    GET.mockResolvedValue(failure(500, undefined, 'r-abc123def456'))
    await expect(getUser('x')).rejects.toThrow('Request failed (500) (ref r-abc123def456)')
  })

  it('leaves the message unchanged without the header', async () => {
    PUT.mockResolvedValue(failure(422, { detail: 'nope' }))
    await expect(setUserRoles('u1', [])).rejects.toThrow(/^nope$/)
  })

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
