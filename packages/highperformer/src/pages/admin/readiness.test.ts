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

const AT = '2026-12-01T00:00:00'
const md = (o: object = {}) =>
  ({
    status: 'ok', fetched_at: AT, last_attempt_at: AT, error: null,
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

const conf = (level: Conformance['level'], missing: Partial<Conformance['missing']> = {}): Conformance => ({
  schema_version: '1', level, missing: { explorable: [], described: [], harmonised: [], ...missing },
})

const section = (d: AdminDataset, key: 'explore' | 'metadata' | 'chat', s = store(), fields = FIELDS, c?: Conformance) =>
  readiness(d, s, fields, c).sections.find((x) => x.key === key)!
const texts = (d: AdminDataset, key: 'explore' | 'metadata' | 'chat', s = store(), fields = FIELDS, c?: Conformance) =>
  section(d, key, s, fields, c).rows.map((r) => r.text)

describe('readiness', () => {
  it('a healthy public dataset: three sections, each with its rows', () => {
    const r = readiness(dataset(), store(), FIELDS)
    expect(r.statuses).toEqual({ explore: 'ready', metadata: 'unknown', chat: 'fast' })
    expect(r.sections.map((s) => s.key)).toEqual(['explore', 'metadata', 'chat'])
    expect(r.sections.map((s) => [s.label, s.color])).toEqual([['Ready', 'green'], ['Not loaded yet', 'grey'], ['Fast', 'green']])
    expect(texts(dataset(), 'explore')).toEqual([`Harvested ${relativeTime(AT)}`, 'Opens in viewer', 'Filters 4/4 set'])
    expect(r.access).toEqual({ text: 'Public', tab: 'overview' })
  })

  it('never harvested: Explore asks for a harvest and the others wait on it', () => {
    const d = dataset({ metadata: null, bindings: [] })
    const r = readiness(d, store(), FIELDS, conf('not_explorable'))
    expect(r.sections.map((s) => s.label)).toEqual(['Not harvested', 'Waiting on Explore', 'Waiting on Explore'])
    expect(r.sections[1].ladder).toBeUndefined()
    expect(texts(d, 'explore')).toEqual(['Not harvested', "Can't open", 'Filters: harvest first'])
  })

  it('a failed harvest says when', () => {
    const d = dataset({ metadata: md({ status: 'error', error: 'boom' }) })
    expect(section(d, 'explore').label).toBe('Harvest failed')
    expect(section(d, 'explore').rows[0]).toMatchObject({ status: 'warn', text: `Harvest failed ${relativeTime(AT)}`, tab: 'overview' })
  })

  it("can't open falls back to the store check until conformance loads", () => {
    const s = store({ explorable_problems: ['No embedding'] })
    expect(section(dataset(), 'explore', s).label).toBe("Can't open")
    expect(section(dataset(), 'explore', s).color).toBe('red')
    expect(section(dataset(), 'explore', s).rows[1]).toMatchObject({ status: 'bad', text: "Can't open: No embedding", tab: 'versions' })
    const item = { text: 'No expression matrix', tab: 'stores' as const, field: null }
    expect(section(dataset(), 'explore', store(), FIELDS, conf('not_explorable', { explorable: [item] })).rows[1].text).toBe("Can't open: No expression matrix")
  })

  it('a filter with no source leaves filters short', () => {
    const d = dataset({ bindings: [...FIELDS.slice(0, 3).map((f) => bound(f.key)), bound('assay', { column: null, values: null })] })
    expect(section(d, 'explore').label).toBe('Filters 3/4 set')
    expect(section(d, 'explore').rows[2]).toMatchObject({ status: 'warn', text: 'Filters 3/4 set', tab: 'fields' })
  })

  it('an explicit None and a constant both count as set', () => {
    const d = dataset({
      bindings: [bound('tissue'), bound('cell_type'), bound('disease', { state: 'none', column: null, values: null }), bound('assay', { state: 'constant', column: null, constant: '10x' })],
    })
    expect(section(d, 'explore').rows[2]).toMatchObject({ status: 'ok', text: 'Filters 4/4 set' })
  })

  it('a non-live store counts a column-fed filter as set only if that store has the column', () => {
    const cols = ['tissue', 'cell_type', 'disease'].map((name) => ({ name, dtype: 'categorical', values: ['x'] }))
    const d = dataset({
      metadata: md({ obs_columns: cols }),
      bindings: [bound('tissue'), bound('cell_type'), bound('disease'), bound('assay', { state: 'column', column: 'assay' })],
    })
    expect(section(d, 'explore', store({ is_active: false })).label).toBe('Filters 3/4 set')
    expect(section(d, 'explore', store({ is_active: true })).label).toBe('Ready')
  })

  it('no enabled filters is just information', () => {
    expect(section(dataset(), 'explore', store(), []).rows[2]).toMatchObject({ status: 'info', text: 'No filters' })
    expect(section(dataset(), 'explore', store(), []).label).toBe('Ready')
  })

  describe('metadata', () => {
    const ladderOf = (c?: Conformance) => section(dataset(), 'metadata', store(), FIELDS, c).ladder

    it('its label and colour follow conformance', () => {
      const of = (c: Conformance) => section(dataset(), 'metadata', store(), FIELDS, c)
      expect([of(conf('harmonised')).label, of(conf('harmonised')).color]).toEqual(['Ontology mapped', 'green'])
      expect([of(conf('described')).label, of(conf('described')).color]).toEqual(['Core fields linked', 'gold'])
      const none = ['cell_type', 'tissue', 'disease', 'assay', 'organism'].map((f) => ({ text: `${f}: no column assigned`, tab: 'fields' as const, field: f }))
      const genes = { text: 'Gene symbols unknown', tab: 'overview' as const, field: null }
      expect([of(conf('explorable', { described: [...none, genes] })).label, of(conf('explorable', { described: [...none, genes] })).color]).toEqual(['Not linked', 'grey'])
    })

    it('in progress (gold) once either step has started', () => {
      const of = (c: Conformance) => section(dataset(), 'metadata', store(), FIELDS, c)
      const tissue = { text: 'Tissue: no column assigned', tab: 'fields' as const, field: 'tissue' }
      expect([of(conf('explorable', { described: [tissue] })).label, of(conf('explorable', { described: [tissue] })).color]).toEqual(['In progress', 'gold'])
      expect(readiness(dataset(), store(), FIELDS, conf('explorable', { described: [tissue] })).statuses.metadata).toBe('in-progress')
    })

    it('no ladder until conformance loads', () => {
      expect(ladderOf(undefined)).toBeUndefined()
    })

    it('the ladder has the two metadata steps and lists what each unreached one needs', () => {
      const b = { text: 'Tissue: no column assigned', tab: 'fields' as const, field: 'tissue' }
      const c = { text: 'Disease: 3 values not confirmed', tab: 'ontology' as const, field: 'disease' }
      const ladder = ladderOf(conf('explorable', { described: [b], harmonised: [c] }))
      expect(ladder?.map((s) => [s.level, s.label, s.reached, s.missing])).toEqual([
        ['described', 'Core fields linked', false, [b]],
        ['harmonised', 'Ontology mapped', false, [c]],
      ])
      expect(ladder?.[0].meaning).toBe('Cell type, tissue, disease, assay and organism are linked, and gene symbols are known.')
      expect(ladderOf(conf('harmonised'))?.every((s) => s.reached && s.missing.length === 0)).toBe(true)
    })

    it('Ontology mapped counts the linked core fields whose values are all confirmed', () => {
      const m = (field: string, text: string) => ({ text, tab: 'ontology' as const, field })
      const unlinked = (field: string) => ({ text: `${field}: no column assigned`, tab: 'fields' as const, field })
      const genes = { text: 'Gene symbols unknown', tab: 'overview' as const, field: null }
      const step = (c: Conformance) => ladderOf(c)?.find((s) => s.level === 'harmonised')
      const two = [m('disease', 'Disease: 3 values not confirmed'), m('disease', 'Disease: 1 value uses deprecated terms'), m('tissue', 'Tissue: 2 values not confirmed')]
      expect(step(conf('described', { harmonised: two }))?.progress).toEqual({ done: 3, total: 5 })
      const all = ['cell_type', 'tissue', 'disease', 'assay', 'organism'].map((f) => m(f, `${f}: 1 value not confirmed`))
      expect(step(conf('described', { harmonised: all }))?.progress).toBeUndefined()
      // While core fields are still being linked: out of the linked ones only.
      expect(step(conf('explorable', { described: [unlinked('assay')], harmonised: two }))?.progress).toEqual({ done: 2, total: 4 })
      // Every linked field confirmed: green while core fields are still being linked.
      expect(step(conf('explorable', { described: [unlinked('assay')] }))).toMatchObject({ reached: true, missing: [] })
      expect(step(conf('explorable', { described: [unlinked('assay')] }))?.progress).toBeUndefined()
      expect(step(conf('explorable', { described: [genes] }))?.reached).toBe(true)
      const none = ['cell_type', 'tissue', 'disease', 'assay', 'organism'].map(unlinked)
      expect(step(conf('explorable', { described: none }))?.progress).toBeUndefined()
      expect(step(conf('harmonised'))?.progress).toBeUndefined()
    })

    it('Core fields linked shows how far along it is: five core fields and gene symbols', () => {
      const f = (field: string) => ({ text: `${field}: no column assigned`, tab: 'fields' as const, field })
      const genes = { text: 'Gene symbols unknown', tab: 'overview' as const, field: null }
      const step = (c: Conformance) => ladderOf(c)?.find((s) => s.level === 'described')
      expect(step(conf('explorable', { described: [f('assay')] }))?.progress).toEqual({ done: 5, total: 6 })
      expect(step(conf('explorable', { described: [f('assay'), genes] }))?.progress).toEqual({ done: 4, total: 6 })
      const none = ['cell_type', 'tissue', 'disease', 'assay', 'organism'].map(f)
      expect(step(conf('explorable', { described: [...none, genes] }))?.progress).toBeUndefined()
      expect(step(conf('described'))?.progress).toBeUndefined()
    })
  })

  describe('chat', () => {
    const strata = (atomic: object | null, coarse: object[]) => md({ strata: { schema_version: '1', atomic, coarse } })

    it('lists anonymous chat and MCP; anonymous is a warning only while it takes effect', () => {
      expect(section(dataset({ anonymous_chat: true, mcp_enabled: true }), 'chat').rows[0]).toMatchObject({ status: 'warn', text: 'Chat on · anonymous · MCP', tab: 'overview' })
      expect(section(dataset({ chat_enabled: false, mcp_enabled: true }), 'chat').rows[0]).toMatchObject({ status: 'info', text: 'Chat off · MCP' })
      expect(section(dataset({ is_public: false, required_roles: ['lab'], anonymous_chat: true }), 'chat').rows[0]).toMatchObject({ status: 'info', text: 'Chat on' })
    })

    it('a strata row for each case, opening the Strata tab', () => {
      const row = (d: AdminDataset) => section(d, 'chat').rows[1]
      expect(row(dataset({ metadata: strata({ n_strata: 4 }, [{ slug: 'a' }, { slug: 'b' }]) }))).toMatchObject({ status: 'ok', text: 'Grouping table · 2 shortcut tables', tab: 'strata' })
      expect(row(dataset({ metadata: strata({ n_strata: 4 }, []) }))).toMatchObject({ status: 'warn', text: 'Grouping table only, no shortcut tables' })
      expect(row(dataset({ metadata: strata(null, [{ slug: 'a' }]) }))).toMatchObject({ status: 'ok', text: '1 shortcut table' })
      expect(row(dataset({ metadata: strata(null, []) }))).toMatchObject({ status: 'todo', text: 'No strata tables' })
      expect(row(dataset({ metadata: md({ strata: null }) }))).toMatchObject({ status: 'warn', text: 'Strata unknown' })
    })

    it('slow chat explains itself', () => {
      const slow = section(dataset({ metadata: strata({ n_strata: 4 }, []) }), 'chat')
      expect([slow.label, slow.color, slow.note]).toEqual(['Slow', 'gold', 'Chat works, but big questions scan all cells.'])
      expect(section(dataset(), 'chat').note).toBeUndefined()
    })
  })

  it('private access names its roles', () => {
    expect(readiness(dataset({ is_public: false, required_roles: ['lab'] }), store(), FIELDS).access).toEqual({ text: 'Private · lab', tab: 'overview' })
  })
})
