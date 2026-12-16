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

export type TermDetail = components['schemas']['TermDetailResponse']
export type OntologyHit = components['schemas']['TermResult']

const LOOKUP_LIMIT = 25

/** Terms of one ontology matching a typed query. */
export async function searchOntology(ontology: string, q: string): Promise<OntologyHit[]> {
  const { data, error, response } = await api.GET('/api/admin/terms', {
    params: { query: { q, ontology, limit: LOOKUP_LIMIT } },
  })
  if (!response?.ok || !data) fail(error, response, 'Search')
  return data.results
}

/** One term in full, or null when the term is unknown. */
export async function getTermDetail(termId: string): Promise<TermDetail | null> {
  const { data, error, response } = await api.GET('/api/admin/terms/{term_id}', { params: { path: { term_id: termId } } })
  if (response?.status === 404) return null
  if (!response?.ok || !data) fail(error, response, 'Term')
  return data
}
