import type { Conformance } from './conformanceApi'
import type { components } from '@cbioportal-cell-explorer/api-client'
import { harvestState, relativeTime, strataState } from './adminFormat'
import { LADDER, levelLabel, levelMeaning } from './ontologyLevel'
import { enabledFilters, filterState, isHarvested } from './filterMapping'
import { plural, rolesText } from './statusIcons'
import { sectionStatuses, statusInfo, statusLabel, type DotColor, type SectionKey, type SectionStatuses } from './readinessSections'
import type { AdminStore } from './storesApi'
import type { DiagnosticSection } from './tabs/DiagnosticsTab'
import type { AdminDataset, AdminField } from './types'

export type ReadinessStatus = 'ok' | 'warn' | 'bad' | 'todo' | 'info'

type MissingItem = components['schemas']['MissingItem']

/** One level of the ladder: whether it is reached, and (first unreached only) what it still needs. */
export interface LadderStep {
  level: Conformance['level']
  label: string
  meaning: string
  reached: boolean
  missing: MissingItem[]
  /** For the next level up when some of its requirements already hold. */
  progress?: { done: number; total: number }
}

const CORE_FIELDS = 5
/** Core fields linked needs the five core fields and gene symbols, one missing item each. */
const DESCRIBED_TOTAL = CORE_FIELDS + 1

/** One line in a section: what is done or left, and the dataset tab where it is changed. */
export interface SectionRow {
  text: string
  status: ReadinessStatus
  tab?: string
  section?: DiagnosticSection
}

export interface SectionView {
  key: SectionKey
  label: string
  color: DotColor
  rows: SectionRow[]
  /** Metadata only: Core fields linked, then Ontology mapped. */
  ladder?: LadderStep[]
  note?: string
}

export interface Readiness {
  statuses: SectionStatuses
  sections: SectionView[]
  access: { text: string; tab: 'overview' }
}

const METADATA_STEPS = ['described', 'harmonised'] as const
const rank = (level: Conformance['level']) => (LADDER as readonly string[]).indexOf(level)

/**
 * Where a dataset stands, as the selected store describes it, in three sections: Explore (harvested,
 * opens, filters), Metadata (the ladder) and Chat (chat settings and strata). `dataset` carries that
 * store's metadata; until conformance loads, the store's own explorable check decides whether it opens.
 */
export function readiness(dataset: AdminDataset, store: AdminStore, fields: AdminField[], conformance?: Conformance): Readiness {
  const harvested = isHarvested(dataset)
  const filters = enabledFilters(fields)
  const unset = harvested ? unsetFilters(dataset, store, fields).length : 0
  const level = conformance?.level ?? (harvested && store.explorable_problems.length > 0 ? 'not_explorable' : undefined)
  const ladder = conformance && metadataLadder(conformance)
  const statuses = sectionStatuses(dataset, level, unset, ladder?.some((s) => s.progress) ?? false)
  const blocked = statuses.metadata === 'blocked'
  const filterCounts = { set: filters.length - unset, total: filters.length }

  const hs = harvestState(dataset.metadata)
  const when = hs.kind === 'unknown' ? '' : ` ${relativeTime(hs.at)}`.trimEnd()
  const harvestRow: SectionRow =
    hs.kind === 'ok'
      ? { status: 'ok', text: `Harvested${when}`, tab: 'overview' }
      : hs.kind === 'error'
        ? { status: 'warn', text: `Harvest failed${when}`, tab: 'overview' }
        : { status: 'todo', text: 'Not harvested', tab: 'overview' }
  const problem = conformance?.missing.explorable?.[0]?.text ?? store.explorable_problems[0]
  const opensRow: SectionRow = blocked
    ? { status: harvested ? 'bad' : 'todo', text: problem ? `Can't open: ${problem}` : "Can't open", tab: 'versions' }
    : { status: 'ok', text: 'Opens in viewer' }
  const filtersRow: SectionRow = !harvested
    ? { status: 'todo', text: 'Filters: harvest first', tab: 'fields' }
    : filters.length === 0
      ? { status: 'info', text: 'No filters', tab: 'fields' }
      : { status: unset === 0 ? 'ok' : 'warn', text: `Filters ${filterCounts.set}/${filterCounts.total} set`, tab: 'fields' }

  // Anonymous chat only takes effect on a public dataset with chat on; then it needs a look.
  const anonymous = dataset.anonymous_chat && dataset.chat_enabled && dataset.is_public
  const chatText = [dataset.chat_enabled ? 'Chat on' : 'Chat off', anonymous && 'anonymous', dataset.mcp_enabled && 'MCP']
    .filter(Boolean)
    .join(' · ')
  const chatRow: SectionRow = { status: anonymous ? 'warn' : 'info', text: chatText, tab: 'overview' }

  const view = <K extends SectionKey>(key: K, rows: SectionRow[], extra: Partial<SectionView> = {}): SectionView => ({
    key,
    label: statusLabel(key, statuses[key], filterCounts),
    color: statusInfo(key, statuses[key]).color,
    rows,
    ...extra,
  })

  return {
    statuses,
    sections: [
      view('explore', [harvestRow, opensRow, filtersRow]),
      view('metadata', [], ladder && !blocked ? { ladder } : {}),
      view('chat', [chatRow, strataRow(dataset, harvested)], statuses.chat === 'slow' ? { note: 'Chat works, but big questions scan all cells.' } : {}),
    ],
    access: { text: dataset.is_public ? 'Public' : `Private · ${rolesText(dataset)}`, tab: 'overview' },
  }
}

function strataRow(dataset: AdminDataset, harvested: boolean): SectionRow {
  const tab = 'strata'
  if (!harvested) return { status: 'todo', text: 'Strata: harvest first', tab }
  const state = strataState(dataset.metadata)
  if (state === 'unknown') return { status: 'warn', text: 'Strata unknown', tab }
  if (state === 'none') return { status: 'todo', text: 'No strata tables', tab }
  const { atomic, coarse } = dataset.metadata!.strata!
  if (atomic && coarse.length > 0) return { status: 'ok', text: `Grouping table · ${plural(coarse.length, 'shortcut table')}`, tab }
  if (atomic) return { status: 'warn', text: 'Grouping table only, no shortcut tables', tab }
  return { status: 'ok', text: plural(coarse.length, 'shortcut table'), tab }
}

/**
 * The two metadata steps, reached or not, each unreached one with what it still needs and how far along
 * it is. Ontology mapped counts as reached once every linked core field is confirmed, even while core
 * fields are still being linked; linking another field takes it back to in progress.
 */
function metadataLadder(c: Conformance): LadderStep[] {
  const at = rank(c.level)
  return METADATA_STEPS.map((level) => {
    const progress = rank(level) <= at ? undefined : progressOf(level, c)
    const reached = rank(level) <= at || (progress != null && progress.done === progress.total)
    return {
      level,
      label: levelLabel(level),
      meaning: levelMeaning(level),
      reached,
      missing: reached ? [] : (c.missing[level] ?? []),
      ...(reached ? {} : { progress }),
    }
  })
}

const fieldsIn = (missing: MissingItem[] = []) => new Set(missing.flatMap((m) => (m.field ? [m.field] : []))).size

/**
 * How far along a step not yet reached is, when it has started. Core fields linked: the five core
 * fields and gene symbols. Ontology mapped: the linked core fields whose values are all confirmed, out
 * of the linked ones.
 */
function progressOf(level: LadderStep['level'], c: Conformance): LadderStep['progress'] {
  if (level === 'described') {
    const done = DESCRIBED_TOTAL - (c.missing.described?.length ?? 0)
    return done > 0 && done < DESCRIBED_TOTAL ? { done, total: DESCRIBED_TOTAL } : undefined
  }
  const linked = rank(c.level) >= rank('described') ? CORE_FIELDS : CORE_FIELDS - fieldsIn(c.missing.described)
  const done = linked - fieldsIn(c.missing.harmonised)
  return done > 0 ? { done, total: linked } : undefined
}

/**
 * The enabled filters not set on `store`. `dataset` is the dataset as that
 * store describes it. A filter counts as set when something feeds it or it is
 * explicitly None; a column-fed filter on a store that isn't live also needs
 * the column in that store.
 */
export function unsetFilters(dataset: AdminDataset, store: AdminStore, fields: AdminField[]): AdminField[] {
  const columns = new Set((dataset.metadata?.obs_columns ?? []).map((c) => c.name))
  const isSet = (f: AdminField) => {
    const state = filterState(dataset, f)
    if (state.kind === 'constant' || state.kind === 'none') return true
    if (state.kind !== 'auto' && state.kind !== 'set') return false
    return store.is_active || columns.has(state.column.name)
  }
  return enabledFilters(fields).filter((f) => !isSet(f))
}
