import { beforeEach, describe, expect, it, vi } from 'vitest'

const getMock = vi.hoisted(() => vi.fn())
const postMock = vi.hoisted(() => vi.fn())
const putMock = vi.hoisted(() => vi.fn())
vi.mock('../../api', () => ({ api: { GET: getMock, POST: postMock, PUT: putMock } }))

import { createField, listFields, updateField } from './fieldsApi'

const field = { key: 'tissue', label: 'Tissue', kind: 'schema', canonical: 'tissue', suggested: [], description: null, filter: null }

describe('fieldsApi', () => {
  beforeEach(() => {
    getMock.mockReset()
    postMock.mockReset()
    putMock.mockReset()
  })

  it('listFields returns the fields', async () => {
    getMock.mockResolvedValue({ data: { fields: [field] }, response: { ok: true, status: 200 } })
    await expect(listFields()).resolves.toEqual([field])
    expect(getMock).toHaveBeenCalledWith('/api/admin/fields')
  })

  it('createField POSTs the body', async () => {
    postMock.mockResolvedValue({ data: field, response: { ok: true, status: 201 } })
    const body = { key: 'tissue', label: 'Tissue', canonical: 'tissue', suggested: [] }
    await expect(createField(body)).resolves.toBe(field)
    expect(postMock).toHaveBeenCalledWith('/api/admin/fields', { body })
  })

  it('createField throws the 409 detail', async () => {
    postMock.mockResolvedValue({ error: { detail: 'key already used' }, response: { ok: false, status: 409 } })
    await expect(createField({ key: 'x', label: 'X', canonical: 'x', suggested: [] })).rejects.toThrow('key already used')
  })

  it('updateField PUTs only the patch', async () => {
    putMock.mockResolvedValue({ data: field, response: { ok: true, status: 200 } })
    await updateField('tissue', { label: 'Organ' })
    expect(putMock).toHaveBeenCalledWith('/api/admin/fields/{key}', {
      params: { path: { key: 'tissue' } },
      body: { label: 'Organ' },
    })
  })

  it('falls back to a status message', async () => {
    putMock.mockResolvedValue({ error: {}, response: { ok: false, status: 500 } })
    await expect(updateField('x', { label: 'Y' })).rejects.toThrow('Save failed (500)')
  })
})
