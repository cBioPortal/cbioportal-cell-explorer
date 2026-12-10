import { describe, expect, it } from 'vitest'
import {
  collectionName,
  facetLabelFor,
  harvestState,
  parseServerTime,
  relativeTime,
  strataState,
} from './adminFormat'
import type {
  AdminCollection,
  AdminDataset,
  FacetDefinition,
} from './types'

type Metadata = NonNullable<AdminDataset['metadata']>

function metadata(overrides: Partial<Metadata> = {}): Metadata {
  return {
    n_obs: 10,
    n_vars: 5,
    zarr_version: 3,
    obsm_keys: [],
    obs_columns: [],
    var_columns: [],
    layers: [],
    x_dtype: null,
    x_encoding: null,
    fetched_at: '2026-12-01T00:00:00Z',
    last_attempt_at: '2026-12-02T00:00:00Z',
    status: 'ok',
    error: null,
    ...overrides,
  } as Metadata
}

describe('strataState', () => {
  it('is unknown when metadata is null', () => {
    expect(strataState(null)).toBe('unknown')
  })

  it('is unknown when metadata has no strata', () => {
    expect(strataState(metadata({ strata: null }))).toBe('unknown')
  })

  it('is none when atomic is null and coarse is empty', () => {
    expect(
      strataState(
        metadata({ strata: { schema_version: '1', atomic: null, coarse: [] } }),
      ),
    ).toBe('none')
  })

  it('is yes when the summary is populated', () => {
    expect(
      strataState(
        metadata({
          strata: {
            schema_version: '1',
            atomic: { axes: ['organ'], n_strata: 3 },
            coarse: [{ slug: 'organ', axes: ['organ'], n_strata: 3 }],
          },
        }),
      ),
    ).toBe('yes')
  })

  it('is yes when only coarse tables exist', () => {
    expect(
      strataState(
        metadata({
          strata: {
            schema_version: null,
            atomic: null,
            coarse: [{ slug: 'organ', axes: ['organ'], n_strata: 2 }],
          },
        }),
      ),
    ).toBe('yes')
  })
})

describe('facetLabelFor', () => {
  const defs: FacetDefinition[] = [
    { key: 'tissue', label: 'Tissue', order: 1, columns: ['organ', 'tissue'] },
    { key: 'disease', label: 'Disease', order: 2, columns: ['disease'] },
  ]

  it('returns the facet label for an exact column match', () => {
    expect(facetLabelFor('organ', defs)).toBe('Tissue')
  })

  it('is case-sensitive', () => {
    expect(facetLabelFor('Organ', defs)).toBeNull()
  })

  it('returns null when no facet lists the column', () => {
    expect(facetLabelFor('cell_type', defs)).toBeNull()
  })
})

describe('harvestState', () => {
  it('is unknown when metadata is null', () => {
    expect(harvestState(null)).toEqual({ kind: 'unknown' })
  })

  it('is ok with the last attempt time when status is ok', () => {
    expect(harvestState(metadata({ status: 'ok' }))).toEqual({
      kind: 'ok',
      at: '2026-12-02T00:00:00Z',
    })
  })

  it('is error with the attempt time and message when status is error', () => {
    expect(
      harvestState(
        metadata({ status: 'error', error: 'boom', last_attempt_at: '2026-12-03T00:00:00Z' }),
      ),
    ).toEqual({ kind: 'error', at: '2026-12-03T00:00:00Z', error: 'boom' })
  })
})

describe('collectionName', () => {
  const collections = [
    { id: 'c1', name: 'Atlas', slug: 'atlas' },
    { id: 'c2', name: 'Other', slug: 'other' },
  ] as AdminCollection[]

  it('returns the matching collection name', () => {
    expect(collectionName('c2', collections)).toBe('Other')
  })

  it('returns null for a null id', () => {
    expect(collectionName(null, collections)).toBeNull()
  })

  it('returns null when no collection matches', () => {
    expect(collectionName('missing', collections)).toBeNull()
  })
})

describe('parseServerTime', () => {
  it('reads a timestamp without a zone as UTC', () => {
    expect(parseServerTime('2026-12-09T21:36:18.830503')).toBe(Date.UTC(2026, 11, 9, 21, 36, 18, 830))
  })

  it('keeps an explicit zone', () => {
    expect(parseServerTime('2026-12-09T21:36:18+01:00')).toBe(Date.UTC(2026, 11, 9, 20, 36, 18))
    expect(parseServerTime('2026-12-09T21:36:18Z')).toBe(Date.UTC(2026, 11, 9, 21, 36, 18))
  })

  it('returns NaN for garbage', () => {
    expect(parseServerTime('nope')).toBeNaN()
  })
})

describe('relativeTime', () => {
  const now = Date.UTC(2026, 11, 9, 22, 0, 0)

  it('treats zone-less server times as UTC', () => {
    expect(relativeTime('2026-12-09T21:36:18.830503', now)).toBe('23m ago')
  })

  it('says just now under a minute', () => {
    expect(relativeTime('2026-12-09T21:59:30', now)).toBe('just now')
  })

  it('uses the largest unit', () => {
    expect(relativeTime('2026-12-09T19:00:00', now)).toBe('3h ago')
    expect(relativeTime('2026-12-07T22:00:00', now)).toBe('2d ago')
  })
})
