import { describe, expect, it } from 'vitest'
import { stageLabel, storeLabel, storeStage } from './storeStage'
import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminField, FieldBinding } from './types'

const filterField = (key: string, label: string, order: number): AdminField =>
  ({ key, label, kind: 'schema', canonical: key, suggested: [], ontologies: [], release: null, description: null, filter: { order, enabled: true } }) as AdminField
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

const stageOf = (s: AdminStore) => storeStage(DATASET, s, FIELDS)

describe('storeStage', () => {
  it('the live store is Live even when its harvest failed', () => {
    const s = store({ is_active: true, last_live_at: '2026-12-01T00:00:00', metadata: md(undefined, { status: 'error', error: 'boom' }) })
    expect(stageOf(s)).toEqual({ stage: 'live', notReady: [] })
  })

  it('a store that was live before is Previous, even unharvested', () => {
    expect(stageOf(store({ last_live_at: '2026-12-01T00:00:00', metadata: null })).stage).toBe('previous')
  })

  it('a never-live store passing every check is Ready', () => {
    expect(stageOf(store())).toEqual({ stage: 'ready', notReady: [] })
  })

  it('an unharvested store is a Draft', () => {
    const r = stageOf(store({ metadata: null }))
    expect(r.stage).toBe('draft')
    expect(r.notReady).toContain('Not harvested')
  })

  it('a failed harvest is a Draft', () => {
    expect(stageOf(store({ metadata: md(undefined, { status: 'error', error: 'boom' }) })).notReady).toContain('Harvest failed')
  })

  it("a store that can't open is a Draft and says why", () => {
    const r = stageOf(store({ explorable_problems: ['no X', 'no obs'] }))
    expect(r).toEqual({ stage: 'draft', notReady: ["Doesn't open in the viewer: no X; no obs"] })
  })

  it('a filter linked to a column the store lacks is a Draft naming the filter', () => {
    const r = stageOf(store({ metadata: md(['cell_type']), bindings: [bound('tissue', { state: 'column' }), bound('cell_type')] }))
    expect(r).toEqual({ stage: 'draft', notReady: ['Filter not set: Tissue'] })
  })

  it('a filter with no source is a Draft', () => {
    const r = stageOf(store({ bindings: [bound('tissue', { column: null, values: null }), bound('cell_type')] }))
    expect(r).toEqual({ stage: 'draft', notReady: ['Filter not set: Tissue'] })
  })

  it('unmapped values do not block Ready', () => {
    const r = stageOf(store({ bindings: [bound('tissue', { values: ['lung', 'unknown thing'] }), bound('cell_type')] }))
    expect(r.stage).toBe('ready')
  })
})

describe('store labels', () => {
  it('reads version, stage and label', () => {
    expect(storeLabel(store({ version: 3, label: 'example: neoplastic subset' }), 'draft')).toBe('v3 · Draft · example: neoplastic subset')
    expect(storeLabel(store({ version: 2, is_active: true }), 'live')).toBe('v2 · Live')
  })

  it('names every stage', () => {
    expect((['live', 'previous', 'ready', 'draft'] as const).map(stageLabel)).toEqual(['Live', 'Previous', 'Ready', 'Draft'])
  })
})
