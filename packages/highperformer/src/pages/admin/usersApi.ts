import { api } from '../../api'

type ListParams = {
  q?: string
  disabled?: boolean
  role?: string
  kind?: 'person' | 'service'
  offset?: number
  limit?: number
}

export function fail(error: unknown, status: number | undefined): never {
  const detail = (error as { detail?: unknown } | undefined)?.detail
  if (typeof detail === 'string') throw new Error(detail)
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((d) => (d as { msg?: unknown } | null)?.msg)
      .filter((m): m is string => typeof m === 'string')
    if (msgs.length) throw new Error(msgs.join('; '))
  }
  throw new Error(`Request failed (${status ?? 'network'})`)
}

export async function listUsers(params: ListParams = {}) {
  const { data, error, response } = await api.GET('/api/admin/users', { params: { query: params } })
  if (!response?.ok || !data) fail(error, response?.status)
  return data
}

export async function getUser(id: string) {
  const { data, error, response } = await api.GET('/api/admin/users/{user_id}', {
    params: { path: { user_id: id } },
  })
  if (!response?.ok || !data) fail(error, response?.status)
  return data
}

export async function getUserAccess(id: string) {
  const { data, error, response } = await api.GET('/api/admin/users/{user_id}/access', {
    params: { path: { user_id: id } },
  })
  if (!response?.ok || !data) fail(error, response?.status)
  return data
}

export async function setUserRoles(id: string, roles: string[]) {
  const { data, error, response } = await api.PUT('/api/admin/users/{user_id}/roles', {
    params: { path: { user_id: id } },
    body: { roles },
  })
  if (!response?.ok || !data) fail(error, response?.status)
  return data
}

export async function setUserDisabled(id: string, disabled: boolean) {
  const path = { params: { path: { user_id: id } } }
  const { data, error, response } = disabled
    ? await api.POST('/api/admin/users/{user_id}/disable', path)
    : await api.POST('/api/admin/users/{user_id}/enable', path)
  if (!response?.ok || !data) fail(error, response?.status)
  return data
}

export async function revokeUserMcp(id: string) {
  const { data, error, response } = await api.POST('/api/admin/users/{user_id}/revoke-mcp', {
    params: { path: { user_id: id } },
  })
  if (!response?.ok || !data) fail(error, response?.status)
  return data
}

export async function grantableRoles() {
  const { data, error, response } = await api.GET('/api/admin/roles/grantable')
  if (!response?.ok || !data) fail(error, response?.status)
  return data.roles
}
