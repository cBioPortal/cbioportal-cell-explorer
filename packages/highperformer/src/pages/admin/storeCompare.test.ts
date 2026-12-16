import { describe, expect, it } from 'vitest'
import { compareStores } from './storeCompare'
import type { AdminStore } from './storesApi'
import type { AdminField } from './types'

const meta = (obsm: string[], cols: string[], o: Record<string, unknown> = {}) =>
  ({
    n_obs: 100, n_vars: 50, obsm_keys: obsm, fetched_at: '2026-12-01T00:00:00Z', status: 'ok',
    obs_columns: cols.map((name) => ({ name, dtype: 'categorical', values: ['x'] })), ...o,
  }) as unknown as AdminStore['metadata']
const desc = (x_value_type: string) =>
  ({ detected: null, overrides: {}, effective: { x_value_type, gene_symbol_column: null, gene_id_type: 'symbol', gene_reference: 'unknown' } }) as AdminStore['descriptors']
const store = (id: string, metadata: AdminStore['metadata'], descriptors: AdminStore['descriptors'] = null, bindings: unknown[] = []): AdminStore => ({
  id, datasource_id: 'src', path: `${id}.zarr`, label: null, version: id === 'a' ? 1 : 2, is_active: id === 'a', last_live_at: null, created_at: '', metadata, explorable_problems: [], descriptors,
  bindings: bindings as AdminStore['bindings'], default_view: null,
})
const binding = (field: string, state: string, column: string | null, problem: string | null = null) =>
  ({ field, state, column, constant: state === 'constant' ? 'v' : null, values: null, problem })
const fields = [{ key: 'tissue', label: 'Tissue' }, { key: 'organism', label: 'Organism' }] as AdminField[]

describe('compareStores', () => {
  it('lists added and removed embeddings and obs columns', () => {
    const d = compareStores(store('a', meta(['X_umap'], ['tissue', 'donor'])), store('b', meta(['X_umap', 'X_pca'], ['tissue', 'leiden'])), fields)
    if (d.kind !== 'diff') throw new Error(d.kind)
    expect(d.embeddings).toEqual({ added: ['X_pca'], removed: [] })
    expect(d.obsColumns).toEqual({ added: ['leiden'], removed: ['donor'] })
  })

  it("a field whose draft link has no column is listed, from each store's own links", () => {
    const live = [binding('tissue', 'auto', 'donor'), binding('organism', 'constant', null)]
    const draft = [binding('tissue', 'column', 'donor', 'missing'), binding('organism', 'constant', null)]
    const d = compareStores(store('a', meta([], ['donor']), null, live), store('b', meta([], ['tissue']), null, draft), fields)
    if (d.kind !== 'diff') throw new Error(d.kind)
    expect(d.lostFields).toEqual([{ label: 'Tissue', column: 'donor' }])
    expect(d.switchedFields).toEqual([])
  })

  it("a field the draft links to another column switches, even where the live column exists in the draft", () => {
    const live = [binding('tissue', 'auto', 'tissue')]
    const draft = [binding('tissue', 'column', 'Tissue')]
    const d = compareStores(store('a', meta([], ['tissue'])), store('b', meta([], ['tissue', 'Tissue'])), fields)
    if (d.kind !== 'diff') throw new Error(d.kind)
    expect(d.switchedFields).toEqual([])
    const e = compareStores(store('a', meta([], ['tissue']), null, live), store('b', meta([], ['tissue', 'Tissue']), null, draft), fields)
    if (e.kind !== 'diff') throw new Error(e.kind)
    expect(e.switchedFields).toEqual([{ label: 'Tissue', from: 'tissue', to: 'Tissue' }])
    expect(e.lostFields).toEqual([])
  })

  it('a switch to a constant names the constant', () => {
    const live = [binding('organism', 'column', 'org')]
    const draft = [{ ...binding('organism', 'constant', null), constant: 'Homo sapiens' }]
    const d = compareStores(store('a', meta([], ['org']), null, live), store('b', meta([], []), null, draft), fields)
    if (d.kind !== 'diff') throw new Error(d.kind)
    expect(d.switchedFields).toEqual([{ label: 'Organism', from: 'org', to: "the constant 'Homo sapiens'" }])
  })

  it('descriptors that differ are listed', () => {
    const d = compareStores(store('a', meta([], []), desc('log1p')), store('b', meta([], []), desc('counts')), fields)
    if (d.kind !== 'diff') throw new Error(d.kind)
    expect(d.descriptors).toEqual([{ key: 'x_value_type', from: 'log1p', to: 'counts' }])
  })

  it('a changed resolved share is shown as a percent and release', () => {
    const withShare = (share: { share: number; organism: 'human'; release: string } | null) =>
      ({ detected: null, overrides: {}, effective: { x_value_type: 'log1p', ensembl_resolved_share: share } }) as unknown as AdminStore['descriptors']
    const same = { share: 0.9991, organism: 'human' as const, release: 'GENCODE v44' }
    const d = compareStores(
      store('a', meta([], []), withShare(null)),
      store('b', meta([], []), withShare(same)),
      fields,
    )
    if (d.kind !== 'diff') throw new Error(d.kind)
    expect(d.descriptors).toEqual([{ key: 'ensembl_resolved_share', from: null, to: '99.9% (GENCODE v44)' }])
    const e = compareStores(store('a', meta([], []), withShare(same)), store('b', meta([], []), withShare({ ...same })), fields)
    if (e.kind !== 'diff') throw new Error(e.kind)
    expect(e.descriptors).toEqual([])
  })

  it('an unharvested store cannot be compared', () => {
    expect(compareStores(store('a', meta([], [])), store('b', null), fields)).toEqual({ kind: 'unharvested', which: 'candidate' })
  })
})
