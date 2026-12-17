import { describe, expect, it } from 'vitest'
import { makeLiveWarnings, storeLabel } from './versions'
import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminField, FieldBinding } from './types'

const filterField = (key: string, label: string, order: number): AdminField =>
  ({ key, label, kind: 'schema', canonical: key, suggested: [], ontologies: [], release: null, has_terms: false, placeholders: [], description: null, filter: { order, enabled: true } }) as AdminField
const FIELDS = [filterField('tissue', 'Tissue', 1), filterField('cell_type', 'Cell type', 2)]

const bound = (field: string, o: Partial<FieldBinding> = {}): FieldBinding =>
  ({ field, state: 'auto', column: field, constant: null, values: ['x'], problem: null, ...o }) as FieldBinding

const md = (columns = ['tissue', 'cell_type'], o: object = {}) =>
  ({
    status: 'ok', fetched_at: '2026-12-01T00:00:00', last_attempt_at: '2026-12-01T00:00:00', error: null,
    obs_columns: columns.map((name) => ({ name, dtype: 'categorical', values: ['x'] })),
    ...o,
  }) as unknown as AdminDataset['metadata']

const DATASET = { slug: 'd', metadata: md(), bindings: FIELDS.map((f) => bound(f.key)) } as unknown as AdminDataset

const store = (o: Partial<AdminStore> = {}): AdminStore =>
  ({
    id: 's', version: 2, label: null, path: 'd-v2.zarr', is_active: false, last_live_at: null,
    explorable_problems: [], metadata: md(), bindings: FIELDS.map((f) => bound(f.key)), default_view: null,
    ...o,
  }) as AdminStore

const warn = (s: AdminStore) => makeLiveWarnings(DATASET, s, FIELDS)

describe('makeLiveWarnings', () => {
  it('nothing for the live version', () => {
    expect(warn(store({ is_active: true, bindings: [] }))).toEqual([])
  })

  it('nothing when every enabled filter has a source', () => {
    expect(warn(store())).toEqual([])
  })

  it('names a filter linked to a column the version lacks', () => {
    expect(warn(store({ metadata: md(['cell_type']), bindings: [bound('tissue', { state: 'column' }), bound('cell_type')] }))).toEqual([
      'The Tissue filter has no column assigned in version 2.',
    ])
  })

  it('names a filter with no source', () => {
    expect(warn(store({ bindings: [bound('tissue', { column: null, values: null }), bound('cell_type')] }))).toEqual([
      'The Tissue filter has no column assigned in version 2.',
    ])
  })

  it('nothing for an unharvested version (Make live is blocked for it anyway)', () => {
    expect(warn(store({ metadata: null }))).toEqual([])
  })

  it('unmapped values are not a warning', () => {
    expect(warn(store({ bindings: [bound('tissue', { values: ['lung', 'unknown thing'] }), bound('cell_type')] }))).toEqual([])
  })
})

describe('store labels', () => {
  it('reads number and label, else file name', () => {
    expect(storeLabel(store({ version: 3, label: 'example: neoplastic subset' }))).toBe('3 · example: neoplastic subset')
    expect(storeLabel(store({ version: 2, path: 'atlases/crc/crc_v2.zarr' }))).toBe('2 · crc_v2.zarr')
  })
})
