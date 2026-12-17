import { describe, expect, it } from 'vitest'
import { readiness } from './readiness'
import { relativeTime } from './adminFormat'
import type { Conformance } from './conformanceApi'
import type { AdminStore } from './storesApi'
import type { AdminDataset, AdminField, FieldBinding } from './types'

const filterField = (key: string, order: number): AdminField =>
  ({ key, label: key, kind: 'schema', canonical: key, suggested: [], ontologies: [], release: null, has_terms: false, placeholders: [], description: null, filter: { order, enabled: true } }) as AdminField
const FIELDS = [filterField('tissue', 1), filterField('cell_type', 2), filterField('disease', 3), filterField('assay', 4)]

const bound = (field: string, o: Partial<FieldBinding> = {}): FieldBinding =>
  ({ field, state: 'auto', column: field, constant: null, values: ['x'], problem: null, ...o }) as FieldBinding

const md = (o: object = {}) =>
  ({
    status: 'ok', fetched_at: '2026-12-01T00:00:00', last_attempt_at: '2026-12-01T00:00:00', error: null,
    obs_columns: ['tissue', 'cell_type', 'disease', 'assay'].map((name) => ({ name, dtype: 'categorical', values: ['x'] })),
    strata: { schema_version: '1', atomic: { n_strata: 4 }, coarse: [{ slug: 'a' }] },
    ...o,
  }) as unknown as AdminDataset['metadata']

const dataset = (o: Partial<AdminDataset> = {}): AdminDataset =>
  ({
    slug: 'd', is_public: true, required_roles: [], chat_enabled: true,
    bindings: FIELDS.map((f) => bound(f.key)), metadata: md(), ...o,
  }) as AdminDataset
const store = (o: Partial<AdminStore> = {}): AdminStore => ({ id: 's', is_active: true, explorable_problems: [], ...o }) as AdminStore

const byKey = (d: AdminDataset, s = store(), fields = FIELDS) => Object.fromEntries(readiness(d, s, fields).map((i) => [i.key, i]))

describe('readiness', () => {
  it('a healthy public dataset is ready, in item order', () => {
    const items = readiness(dataset(), store(), FIELDS)
    expect(items.map((i) => i.key)).toEqual(['harvest', 'level', 'filters', 'strata', 'access', 'chat'])
    expect(items.map((i) => i.status)).toEqual(['ok', 'warn', 'ok', 'ok', 'info', 'info'])
    expect(items.map((i) => i.text)).toEqual([`Harvested ${relativeTime('2026-12-01T00:00:00')}`, 'Readiness: Opens in viewer', 'Filters 4/4 set', '2 strata tables', 'Public', 'Chat on'])
  })

  it('a never-harvested dataset asks for a harvest first', () => {
    const r = byKey(dataset({ metadata: null, bindings: [] }))
    expect(r.harvest).toMatchObject({ status: 'todo', text: 'Not harvested' })
    expect(r.level).toMatchObject({ status: 'todo', text: "Readiness: Can't open", tab: 'versions' })
    expect(r.filters).toMatchObject({ status: 'todo', text: 'Filters: harvest first' })
    expect(r.strata).toMatchObject({ status: 'todo', text: 'Strata: harvest first' })
  })

  it('harvest chip says when', () => {
    const at = '2026-12-01T00:00:00'
    expect(byKey(dataset()).harvest).toMatchObject({ status: 'ok', text: `Harvested ${relativeTime(at)}` })
    expect(byKey(dataset({ metadata: md({ status: 'error', error: 'boom' }) })).harvest).toMatchObject({
      status: 'warn',
      text: `Harvest failed ${relativeTime(at)}`,
    })
  })

  it('chat chip lists anonymous chat and MCP', () => {
    expect(byKey(dataset({ chat_enabled: true, anonymous_chat: true, mcp_enabled: true })).chat.text).toBe('Chat on · anonymous · MCP')
    expect(byKey(dataset({ chat_enabled: false, mcp_enabled: true })).chat.text).toBe('Chat off · MCP')
  })

  it('anonymous chat is a warning, and only shown while it takes effect', () => {
    expect(byKey(dataset({ chat_enabled: true, anonymous_chat: true })).chat).toMatchObject({ status: 'warn', text: 'Chat on · anonymous' })
    expect(byKey(dataset({ chat_enabled: false, anonymous_chat: true })).chat).toMatchObject({ status: 'info', text: 'Chat off' })
    expect(byKey(dataset({ is_public: false, required_roles: ['lab'], chat_enabled: true, anonymous_chat: true })).chat).toMatchObject({
      status: 'info',
      text: 'Chat on',
    })
  })

  it('a filter with no source leaves filters short', () => {
    const d = dataset({ bindings: [...FIELDS.slice(0, 3).map((f) => bound(f.key)), bound('assay', { column: null, values: null })] })
    expect(byKey(d).filters).toMatchObject({ status: 'warn', text: 'Filters 3/4 set', tab: 'fields' })
  })

  it('an explicit None and a constant both count as set', () => {
    const d = dataset({
      bindings: [bound('tissue'), bound('cell_type'), bound('disease', { state: 'none', column: null, values: null }), bound('assay', { state: 'constant', column: null, constant: '10x' })],
    })
    expect(byKey(d).filters).toMatchObject({ status: 'ok', text: 'Filters 4/4 set' })
  })

  it('a store that is not explorable warns', () => {
    expect(byKey(dataset(), store({ explorable_problems: ['no 2-D embedding'] })).level).toMatchObject({ status: 'warn', text: "Readiness: Can't open", tab: 'versions' })
  })

  it('no strata tables is a todo that opens the Strata tab', () => {
    const r = byKey(dataset({ metadata: md({ strata: { schema_version: '1', atomic: null, coarse: [] } }) }))
    expect(r.strata).toMatchObject({ status: 'todo', text: 'No strata tables', tab: 'strata' })
    expect(byKey(dataset({ metadata: md({ strata: null }) })).strata).toMatchObject({ status: 'warn', text: 'Strata unknown' })
  })

  it('private access names its roles and opens the Overview', () => {
    const r = byKey(dataset({ is_public: false, required_roles: ['lab'], chat_enabled: false }))
    expect(r.access).toMatchObject({ status: 'info', text: 'Private · lab', tab: 'overview' })
    expect(r.chat).toMatchObject({ status: 'info', text: 'Chat off', tab: 'overview' })
  })

  it('an inactive store counts a column-fed filter as set only if that store has the column', () => {
    const cols = ['tissue', 'cell_type', 'disease'].map((name) => ({ name, dtype: 'categorical', values: ['x'] }))
    const d = dataset({
      metadata: md({ obs_columns: cols }),
      bindings: [bound('tissue'), bound('cell_type'), bound('disease'), bound('assay', { state: 'column', column: 'assay' })],
    })
    expect(byKey(d, store({ is_active: false })).filters).toMatchObject({ status: 'warn', text: 'Filters 3/4 set' })
    const constant = dataset({
      metadata: md({ obs_columns: cols }),
      bindings: [bound('tissue'), bound('cell_type'), bound('disease'), bound('assay', { state: 'constant', column: null, constant: '10x' })],
    })
    expect(byKey(constant, store({ is_active: false })).filters).toMatchObject({ status: 'ok', text: 'Filters 4/4 set' })
  })

  it('no enabled filters is just information', () => {
    expect(byKey(dataset(), store(), []).filters).toMatchObject({ status: 'info', text: 'No filters' })
  })

  describe('level', () => {
    const conf = (level: Conformance['level'], missing: Partial<Conformance['missing']> = {}): Conformance => ({
      schema_version: '1', level, missing: { explorable: [], described: [], harmonised: [], ...missing },
    })
    const levelOf = (c?: Conformance) => readiness(dataset(), store(), FIELDS, c).find((i) => i.key === 'level')

    it('level item reflects conformance', () => {
      expect(levelOf(conf('harmonised'))).toMatchObject({ status: 'ok', text: 'Readiness: Ontology mapped' })
      expect(levelOf(conf('described'))).toMatchObject({ status: 'warn', text: 'Readiness: Core fields linked' })
      expect(levelOf(conf('explorable'))).toMatchObject({ status: 'warn', text: 'Readiness: Opens in viewer' })
      expect(readiness(dataset(), store(), FIELDS, conf('harmonised')).map((i) => i.key).slice(0, 3)).toEqual(['harvest', 'level', 'filters'])
    })

    it('level item links to the first missing tab', () => {
      const item = (text: string, tab: 'fields' | 'ontology' | 'overview' | 'stores') => ({ text, tab, field: null })
      expect(levelOf(conf('not_explorable', { explorable: [item('a', 'stores')], described: [item('b', 'fields')] }))?.tab).toBe('stores')
      expect(levelOf(conf('explorable', { described: [item('b', 'fields')], harmonised: [item('c', 'ontology')] }))?.tab).toBe('fields')
      expect(levelOf(conf('described', { harmonised: [item('c', 'ontology')] }))?.tab).toBe('ontology')
      expect(levelOf(conf('harmonised'))?.tab).toBe('overview')
    })

    it("a harvested dataset that can't open stays a warning once conformance loads", () => {
      expect(levelOf(conf('not_explorable'))).toMatchObject({ status: 'warn', text: "Readiness: Can't open" })
      expect(readiness(dataset({ metadata: null }), store(), FIELDS, conf('not_explorable')).find((i) => i.key === 'level')).toMatchObject({
        status: 'todo',
      })
    })

    it('level falls back to the explorable check until conformance loads', () => {
      expect(levelOf(undefined)).toMatchObject({ status: 'warn', text: 'Readiness: Opens in viewer', tab: 'versions' })
      expect(levelOf(undefined)?.ladder).toBeUndefined()
      expect(readiness(dataset(), store(), FIELDS).map((i) => i.key)).not.toContain('explorable')
    })

    it('ladder marks reached levels and lists what the next one needs', () => {
      const b = { text: 'Tissue: no column assigned', tab: 'fields' as const, field: 'tissue' }
      const c = { text: 'Disease: 3 values not confirmed', tab: 'ontology' as const, field: 'disease' }
      const ladder = levelOf(conf('explorable', { described: [b], harmonised: [c] }))?.ladder
      expect(ladder?.map((s) => [s.level, s.label, s.reached, s.missing])).toEqual([
        ['explorable', 'Opens in viewer', true, []],
        ['described', 'Core fields linked', false, [b]],
        ['harmonised', 'Ontology mapped', false, []],
      ])
      expect(ladder?.[1].meaning).toBe('Cell type, tissue, disease, assay and organism are linked, and gene symbols are known.')
      expect(levelOf(conf('harmonised'))?.ladder?.every((s) => s.reached && s.missing.length === 0)).toBe(true)
    })

    it('Ontology mapped counts the core fields fully mapped', () => {
      const m = (field: string, text: string) => ({ text, tab: 'ontology' as const, field })
      const step = (c: Conformance) => levelOf(c)?.ladder?.find((s) => s.level === 'harmonised')
      const two = [m('disease', 'Disease: 3 values not confirmed'), m('disease', 'Disease: 1 value uses deprecated terms'), m('tissue', 'Tissue: 2 values not confirmed')]
      expect(step(conf('described', { harmonised: two }))?.progress).toEqual({ done: 3, total: 5 })
      const all = ['cell_type', 'tissue', 'disease', 'assay', 'organism'].map((f) => m(f, `${f}: 1 value not confirmed`))
      expect(step(conf('described', { harmonised: all }))?.progress).toBeUndefined()
      expect(step(conf('explorable', { harmonised: two }))?.progress).toBeUndefined()
    })

    it('the next step shows how far along it is: five core fields and gene symbols', () => {
      const f = (field: string) => ({ text: `${field}: no column assigned`, tab: 'fields' as const, field })
      const genes = { text: 'Gene symbols unknown', tab: 'overview' as const, field: null }
      const step = (c: Conformance) => levelOf(c)?.ladder?.find((s) => s.level === 'described')
      expect(step(conf('explorable', { described: [f('assay')] }))?.progress).toEqual({ done: 5, total: 6 })
      expect(step(conf('explorable', { described: [f('assay'), genes] }))?.progress).toEqual({ done: 4, total: 6 })
      const none = ['cell_type', 'tissue', 'disease', 'assay', 'organism'].map(f)
      expect(step(conf('explorable', { described: [...none, genes] }))?.progress).toBeUndefined()
      expect(step(conf('described'))?.progress).toBeUndefined()
      expect(step(conf('not_explorable', { described: [f('assay')] }))?.progress).toBeUndefined()
    })
  })
})
