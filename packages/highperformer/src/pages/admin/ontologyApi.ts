import type { components } from '@cbioportal-cell-explorer/api-client'
import { api } from '../../api'
import { fail } from './apiError'

export type TermSearchResult = components['schemas']['TermSearchResult']
export type TermSearchDataset = components['schemas']['TermSearchDataset']
export type TermCount = components['schemas']['TermHit']
export type AnyTermHit = components['schemas']['TermResult']

/** Terms matching a typed query, across every field. */
export async function searchAnyTerms(q: string): Promise<AnyTermHit[]> {
  const { data, error, response } = await api.GET('/api/admin/terms', { params: { query: { q } } })
  if (!response?.ok || !data) fail(error, response, 'Search')
  return data.results
}

/** Datasets with a confirmed mapping to all of the terms (1 to 5), and the cells behind each. */
export async function termSearch(terms: string[], includeSuggested: boolean): Promise<TermSearchResult> {
  const { data, error, response } = await api.GET('/api/admin/term-search', {
    params: { query: { term: terms, include_suggested: includeSuggested } },
  })
  if (!response?.ok || !data) fail(error, response, 'Search')
  return data
}

export type CoverageRow = components['schemas']['CoverageRow']

/** Every dataset's mapping coverage, the one with the most left to confirm first. */
export async function getCoverage(): Promise<CoverageRow[]> {
  const { data, error, response } = await api.GET('/api/admin/coverage')
  if (!response?.ok || !data) fail(error, response, 'Coverage')
  return data.datasets
}

export type ReferenceSource = components['schemas']['SourceResponse']
export type ReferenceField = components['schemas']['FieldReferenceResponse']

/** Every ontology and gene list the app uses, with provenance, and what each field may use. */
export async function getReference(): Promise<{ sources: ReferenceSource[]; fields: ReferenceField[] }> {
  const { data, error, response } = await api.GET('/api/admin/reference')
  if (!response?.ok || !data) fail(error, response, 'Sources')
  return { sources: data.sources, fields: data.fields }
}

/** The label of one term, or null when it cannot be found. */
export async function getTermLabel(termId: string): Promise<string | null> {
  const { data, response } = await api.GET('/api/admin/terms/{term_id}', { params: { path: { term_id: termId } } })
  return response?.ok && data ? data.label : null
}
