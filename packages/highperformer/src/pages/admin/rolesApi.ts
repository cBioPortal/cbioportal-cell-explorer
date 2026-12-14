import type { components } from '@cbioportal-cell-explorer/api-client'
import { api } from '../../api'
import { fail } from './usersApi'

export type RoleSummary = components['schemas']['RoleSummary']

export async function listRoles(): Promise<RoleSummary[]> {
  const { data, error, response } = await api.GET('/api/admin/roles')
  if (!response?.ok || !data) fail(error, response?.status)
  return data.roles
}

export async function createRole(name: string, description?: string): Promise<RoleSummary> {
  const { data, error, response } = await api.POST('/api/admin/roles', { body: { name, description } })
  if (!response?.ok || !data) fail(error, response?.status)
  return data
}

export async function updateRole(name: string, description: string): Promise<RoleSummary> {
  const { data, error, response } = await api.PUT('/api/admin/roles/{name}', {
    params: { path: { name } },
    body: { description },
  })
  if (!response?.ok || !data) fail(error, response?.status)
  return data
}

export async function deleteRole(name: string): Promise<void> {
  const { error, response } = await api.DELETE('/api/admin/roles/{name}', { params: { path: { name } } })
  if (!response?.ok) fail(error, response?.status)
}
