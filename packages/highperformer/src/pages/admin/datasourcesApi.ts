import type { components } from '@cbioportal-cell-explorer/api-client'
import { api } from '../../api'
import type { AdminDatasource } from './types'
import { fail } from './usersApi'

type Schemas = components['schemas']

export async function createDatasource(body: Schemas['DatasourceCreate']): Promise<AdminDatasource> {
  const { data, error, response } = await api.POST('/api/admin/datasources', { body })
  if (!response?.ok || !data) fail(error, response)
  return data
}

export async function updateDatasource(id: string, body: Schemas['DatasourceUpdate']): Promise<AdminDatasource> {
  const { data, error, response } = await api.PUT('/api/admin/datasources/{datasource_id}', {
    params: { path: { datasource_id: id } },
    body,
  })
  if (!response?.ok || !data) fail(error, response)
  return data
}

/** Refused (409) while any store, active or not, still uses the datasource. */
export async function deleteDatasource(id: string): Promise<void> {
  const { error, response } = await api.DELETE('/api/admin/datasources/{datasource_id}', {
    params: { path: { datasource_id: id } },
  })
  if (!response?.ok) fail(error, response)
}
