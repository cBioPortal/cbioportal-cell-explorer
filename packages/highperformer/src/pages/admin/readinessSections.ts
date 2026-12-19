import { harvestState, strataState } from './adminFormat'
import type { Conformance } from './conformanceApi'
import { isHarvested } from './filterMapping'
import type { DiagnosticSection } from './tabs/DiagnosticsTab'
import type { AdminDataset } from './types'

export type Level = Conformance['level']
export type SectionKey = 'explore' | 'metadata' | 'chat'
export type ExploreStatus = 'ready' | 'filters-unset' | 'harvest-failed' | 'not-harvested' | 'cant-open'
export type MetadataStatus = 'mapped' | 'linked' | 'in-progress' | 'not-linked' | 'unknown' | 'blocked'
export type ChatStatus = 'fast' | 'slow' | 'strata-unknown' | 'off' | 'blocked'

/** Where a dataset stands in each readiness section. */
export interface SectionStatuses {
  explore: ExploreStatus
  metadata: MetadataStatus
  chat: ChatStatus
}

export type DotColor = 'green' | 'gold' | 'grey' | 'red'

export const DOT_HEX: Record<DotColor, string> = { green: '#52c41a', gold: '#faad14', grey: '#d9d9d9', red: '#ff4d4f' }

export const SECTION_LABEL: Record<SectionKey, string> = { explore: 'Explore', metadata: 'Metadata', chat: 'Chat' }

export const SECTION_KEYS: SectionKey[] = ['explore', 'metadata', 'chat']

/** A status's words, dot colour and, when there is something to do, the dataset tab that does it. */
export interface StatusInfo {
  label: string
  color: DotColor
  fix?: { tab: string; section?: DiagnosticSection }
}

const BLOCKED: StatusInfo = { label: 'Waiting on Explore', color: 'grey' }

export const STATUS_INFO: {
  explore: Record<ExploreStatus, StatusInfo>
  metadata: Record<MetadataStatus, StatusInfo>
  chat: Record<ChatStatus, StatusInfo>
} = {
  explore: {
    ready: { label: 'Ready', color: 'green' },
    'filters-unset': { label: 'Filters unset', color: 'gold', fix: { tab: 'fields' } },
    'harvest-failed': { label: 'Harvest failed', color: 'gold', fix: { tab: 'overview' } },
    'not-harvested': { label: 'Not harvested', color: 'grey', fix: { tab: 'overview' } },
    'cant-open': { label: "Can't open", color: 'red', fix: { tab: 'versions' } },
  },
  metadata: {
    mapped: { label: 'Ontology mapped', color: 'green' },
    linked: { label: 'Core fields linked', color: 'gold', fix: { tab: 'ontology' } },
    'in-progress': { label: 'In progress', color: 'gold', fix: { tab: 'fields' } },
    'not-linked': { label: 'Not linked', color: 'grey', fix: { tab: 'fields' } },
    unknown: { label: 'Not loaded yet', color: 'grey' },
    blocked: BLOCKED,
  },
  chat: {
    fast: { label: 'Fast', color: 'green' },
    slow: { label: 'Slow', color: 'gold', fix: { tab: 'strata' } },
    'strata-unknown': { label: 'Strata unknown', color: 'gold', fix: { tab: 'strata' } },
    off: { label: 'Off', color: 'grey', fix: { tab: 'overview' } },
    blocked: BLOCKED,
  },
}

export function statusInfo<K extends SectionKey>(key: K, status: SectionStatuses[K]): StatusInfo {
  return (STATUS_INFO[key] as Record<string, StatusInfo>)[status]
}

/**
 * The three sections of one dataset. `level` is its conformance level (undefined while unknown);
 * `unsetFilters` counts the turned-on filters nothing feeds yet; `metadataStarted` says whether either
 * metadata step has made progress. Metadata and Chat wait on Explore
 * while the dataset has never been harvested or can't open.
 */
export function sectionStatuses(d: AdminDataset, level: Level | undefined, unsetFilters: number, metadataStarted = false): SectionStatuses {
  let explore: ExploreStatus
  if (!isHarvested(d)) explore = 'not-harvested'
  else if (level === 'not_explorable') explore = 'cant-open'
  else if (harvestState(d.metadata).kind === 'error') explore = 'harvest-failed'
  else if (unsetFilters > 0) explore = 'filters-unset'
  else explore = 'ready'

  if (explore === 'not-harvested' || explore === 'cant-open') return { explore, metadata: 'blocked', chat: 'blocked' }

  const metadata: MetadataStatus =
    level === 'harmonised' ? 'mapped' : level === 'described' ? 'linked' : level === 'explorable' ? (metadataStarted ? 'in-progress' : 'not-linked') : 'unknown'

  let chat: ChatStatus
  if (!d.chat_enabled) chat = 'off'
  else if (strataState(d.metadata) === 'unknown') chat = 'strata-unknown'
  else chat = (d.metadata?.strata?.coarse.length ?? 0) > 0 ? 'fast' : 'slow'

  return { explore, metadata, chat }
}

/** A status in words; Explore's unset filters read "Filters x/y set" when the counts are known. */
export function statusLabel<K extends SectionKey>(key: K, status: SectionStatuses[K], filters?: { set: number; total: number }): string {
  if (key === 'explore' && status === 'filters-unset' && filters) return `Filters ${filters.set}/${filters.total} set`
  return statusInfo(key, status).label
}

/** All three sections in words, e.g. "Explore: Ready, Metadata: Core fields linked, Chat: Slow". */
export function readinessText(s: SectionStatuses): string {
  return SECTION_KEYS.map((k) => `${SECTION_LABEL[k]}: ${statusLabel(k, s[k])}`).join(', ')
}
