import { describe, expect, it } from 'vitest'
import { readinessText, sectionStatuses, statusLabel } from './readinessSections'
import type { AdminDataset } from './types'

const md = (o: object = {}) =>
  ({
    status: 'ok', fetched_at: '2026-12-01T00:00:00', last_attempt_at: '2026-12-01T00:00:00', error: null,
    obs_columns: [],
    strata: { schema_version: '1', atomic: { n_strata: 4 }, coarse: [{ slug: 'a' }] },
    ...o,
  }) as unknown as AdminDataset['metadata']

const dataset = (o: Partial<AdminDataset> = {}): AdminDataset =>
  ({ slug: 'd', is_public: true, required_roles: [], chat_enabled: true, bindings: [], metadata: md(), ...o }) as AdminDataset

describe('sectionStatuses', () => {
  it('a harvested dataset with everything is green', () => {
    expect(sectionStatuses(dataset(), 'harmonised', 0)).toEqual({ explore: 'ready', metadata: 'mapped', chat: 'fast' })
  })

  it('never harvested blocks the other sections', () => {
    expect(sectionStatuses(dataset({ metadata: null }), undefined, 0)).toEqual({ explore: 'not-harvested', metadata: 'blocked', chat: 'blocked' })
  })

  it('a failed first harvest counts as not harvested', () => {
    const d = dataset({ metadata: md({ status: 'error', fetched_at: null, error: 'boom' }) })
    expect(sectionStatuses(d, 'not_explorable', 0)).toEqual({ explore: 'not-harvested', metadata: 'blocked', chat: 'blocked' })
  })

  it('a failed re-harvest is gold, not blocking', () => {
    const s = sectionStatuses(dataset({ metadata: md({ status: 'error', error: 'boom' }) }), 'described', 0)
    expect(s.explore).toBe('harvest-failed')
    expect(s.metadata).toBe('linked')
  })

  it('cannot open is red and blocks', () => {
    expect(sectionStatuses(dataset(), 'not_explorable', 0)).toEqual({ explore: 'cant-open', metadata: 'blocked', chat: 'blocked' })
  })

  it('unset filters', () => {
    const s = sectionStatuses(dataset(), 'explorable', 2)
    expect(s.explore).toBe('filters-unset')
    expect(s.metadata).toBe('not-linked')
    expect(sectionStatuses(dataset(), 'explorable', 0, true).metadata).toBe('in-progress')
  })

  it('level not known yet', () => {
    const s = sectionStatuses(dataset(), undefined, 0)
    expect(s.metadata).toBe('unknown')
    expect(s.explore).toBe('ready')
  })

  it('chat', () => {
    const none = md({ strata: { schema_version: '1', atomic: null, coarse: [] } })
    expect(sectionStatuses(dataset({ chat_enabled: false }), 'described', 0).chat).toBe('off')
    expect(sectionStatuses(dataset({ chat_enabled: false, metadata: none }), 'described', 0).chat).toBe('off')
    const atomicOnly = md({ strata: { schema_version: '1', atomic: { n_strata: 4 }, coarse: [] } })
    expect(sectionStatuses(dataset({ metadata: atomicOnly }), 'described', 0).chat).toBe('slow')
    expect(sectionStatuses(dataset({ metadata: none }), 'described', 0).chat).toBe('slow')
    expect(sectionStatuses(dataset({ metadata: md({ strata: null }) }), 'described', 0).chat).toBe('strata-unknown')
    expect(sectionStatuses(dataset(), 'described', 0).chat).toBe('fast')
  })
})

describe('labels', () => {
  it('filters show counts, and the summary reads each section', () => {
    expect(statusLabel('explore', 'filters-unset', { set: 4, total: 6 })).toBe('Filters 4/6 set')
    expect(statusLabel('explore', 'filters-unset')).toBe('Filters unset')
    expect(statusLabel('chat', 'slow')).toBe('Slow')
    expect(readinessText({ explore: 'ready', metadata: 'linked', chat: 'slow' })).toBe('Explore: Ready, Metadata: Core fields linked, Chat: Slow')
  })
})
