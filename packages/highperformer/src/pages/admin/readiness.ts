import type { Conformance } from './conformanceApi'
import type { components } from '@cbioportal-cell-explorer/api-client'
import { harvestState, relativeTime, strataState } from './adminFormat'
import { LADDER, levelLabel, levelMeaning } from './ontologyLevel'
import { enabledFilters, filterState, isHarvested } from './filterMapping'
import { plural, rolesText } from './statusIcons'
import type { AdminStore } from './storesApi'
import type { DiagnosticSection } from './tabs/DiagnosticsTab'
import type { AdminDataset, AdminField } from './types'

export type ReadinessStatus = 'ok' | 'warn' | 'todo' | 'info'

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

/**
 * Requirements per level that can be counted, as the server's conformance lists them: Core fields linked
 * needs the five core fields and gene symbols (one missing item each); Ontology mapped needs each core field
 * fully mapped (a field may have several missing items).
 */
const REQUIREMENTS: Partial<Record<LadderStep['level'], { total: number; left: (missing: MissingItem[]) => number }>> = {
  described: { total: 6, left: (missing) => missing.length },
  harmonised: { total: 5, left: (missing) => new Set(missing.map((m) => m.field ?? m.text)).size },
}

export interface ReadinessItem {
  key: 'harvest' | 'level' | 'filters' | 'strata' | 'access' | 'chat'
  status: ReadinessStatus
  text: string
  /** The dataset tab where the item is fixed or changed. */
  tab: string
  section?: DiagnosticSection
  /** The levels, for the Readiness chip once conformance has loaded. */
  ladder?: LadderStep[]
}

/**
 * What is done and what is left for a dataset, as the selected store
 * describes it. `dataset` carries that store's metadata; `store` is the
 * selected store. A filter counts as set when something feeds it or it is
 * explicitly None ("this dataset has no X" is a decision, not a gap).
 */
export function readiness(dataset: AdminDataset, store: AdminStore, fields: AdminField[], conformance?: Conformance): ReadinessItem[] {
  const harvested = isHarvested(dataset)
  const hs = harvestState(dataset.metadata)
  const h = hs.kind

  const when = hs.kind === 'unknown' ? '' : ` ${relativeTime(hs.at)}`.trimEnd()
  const harvest: ReadinessItem =
    h === 'ok'
      ? { key: 'harvest', status: 'ok', text: `Harvested${when}`, tab: 'overview' }
      : h === 'error'
        ? { key: 'harvest', status: 'warn', text: `Harvest failed${when}`, tab: 'overview' }
        : { key: 'harvest', status: 'todo', text: 'Not harvested', tab: 'overview' }

  // Until conformance loads, the store's own explorable check decides between the two lowest levels.
  const levelItem: ReadinessItem = conformance
    ? levelOf(conformance, harvested)
    : !harvested
      ? { key: 'level', status: 'todo', text: LEVELS.not_explorable.text, tab: 'versions' }
      : store.explorable_problems.length === 0
        ? { key: 'level', status: LEVELS.explorable.status, text: LEVELS.explorable.text, tab: 'versions' }
        : { key: 'level', status: 'warn', text: LEVELS.not_explorable.text, tab: 'versions' }

  const filters = enabledFilters(fields)
  let filterItem: ReadinessItem
  if (!harvested) filterItem = { key: 'filters', status: 'todo', text: 'Filters: harvest first', tab: 'fields' }
  else if (filters.length === 0) filterItem = { key: 'filters', status: 'info', text: 'No filters', tab: 'fields' }
  else {
    const set = filters.length - unsetFilters(dataset, store, fields).length
    const text = `Filters ${set}/${filters.length} set`
    filterItem = { key: 'filters', status: set === filters.length ? 'ok' : 'warn', text, tab: 'fields' }
  }

  const strataTab = { tab: 'strata' }
  let strata: ReadinessItem
  if (!harvested) strata = { key: 'strata', status: 'todo', text: 'Strata: harvest first', ...strataTab }
  else {
    const state = strataState(dataset.metadata)
    if (state === 'none') strata = { key: 'strata', status: 'todo', text: 'No strata tables', ...strataTab }
    else if (state === 'unknown') strata = { key: 'strata', status: 'warn', text: 'Strata unknown', ...strataTab }
    else {
      const s = dataset.metadata!.strata!
      strata = { key: 'strata', status: 'ok', text: plural((s.atomic ? 1 : 0) + s.coarse.length, 'strata table'), ...strataTab }
    }
  }

  const access: ReadinessItem = {
    key: 'access',
    status: 'info',
    text: dataset.is_public ? 'Public' : `Private · ${rolesText(dataset)}`,
    tab: 'overview',
  }
  // Anonymous chat only takes effect on a public dataset with chat on; then it needs a look.
  const anonymous = dataset.anonymous_chat && dataset.chat_enabled && dataset.is_public
  const chatText = [dataset.chat_enabled ? 'Chat on' : 'Chat off', anonymous && 'anonymous', dataset.mcp_enabled && 'MCP']
    .filter(Boolean)
    .join(' · ')
  const chat: ReadinessItem = { key: 'chat', status: anonymous ? 'warn' : 'info', text: chatText, tab: 'overview' }

  return [harvest, levelItem, filterItem, strata, access, chat]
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

const LEVELS = {
  not_explorable: { status: 'todo', text: `Readiness: ${levelLabel('not_explorable')}`, next: 'explorable' },
  explorable: { status: 'warn', text: `Readiness: ${levelLabel('explorable')}`, next: 'described' },
  described: { status: 'warn', text: `Readiness: ${levelLabel('described')}`, next: 'harmonised' },
  harmonised: { status: 'ok', text: `Readiness: ${levelLabel('harmonised')}`, next: null },
} as const

/** The level with its ladder, linked to the tab of the first thing missing for the next level up. */
function levelOf(c: Conformance, harvested: boolean): ReadinessItem {
  const { text, next } = LEVELS[c.level]
  // Harvested but can't open is a problem to look at, not just a step still to do.
  const status: ReadinessStatus = c.level === 'not_explorable' && harvested ? 'warn' : LEVELS[c.level].status
  const first = next ? c.missing[next]?.[0] : undefined
  const reachedUpTo = c.level === 'not_explorable' ? -1 : LADDER.indexOf(c.level)
  const ladder = LADDER.map((level, i) => ({
    level,
    label: levelLabel(level),
    meaning: levelMeaning(level),
    reached: i <= reachedUpTo,
    missing: i === reachedUpTo + 1 ? (c.missing[level] ?? []) : [],
    ...(i === reachedUpTo + 1 ? progressOf(level, c.missing[level] ?? []) : {}),
  }))
  return { key: 'level', status, text, tab: first?.tab ?? 'overview', ladder }
}

function progressOf(level: LadderStep['level'], missing: MissingItem[]): Pick<LadderStep, 'progress'> {
  const req = REQUIREMENTS[level]
  if (req == null) return {}
  const total = req.total
  const done = total - req.left(missing)
  return done > 0 && done < total ? { progress: { done, total } } : {}
}
