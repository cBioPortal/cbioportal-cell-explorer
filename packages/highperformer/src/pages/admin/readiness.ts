import type { Conformance } from './conformanceApi'
import { harvestState, relativeTime, strataState } from './adminFormat'
import { levelLabel } from './ontologyLevel'
import { enabledFilters, filterState, isHarvested } from './filterMapping'
import { plural, rolesText } from './statusIcons'
import type { AdminStore } from './storesApi'
import type { DiagnosticSection } from './tabs/DiagnosticsTab'
import type { AdminDataset, AdminField } from './types'

export type ReadinessStatus = 'ok' | 'warn' | 'todo' | 'info'

export interface ReadinessItem {
  key: 'harvest' | 'explorable' | 'level' | 'filters' | 'strata' | 'access' | 'chat'
  status: ReadinessStatus
  text: string
  /** The dataset tab where the item is fixed or changed. */
  tab: string
  section?: DiagnosticSection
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

  const explorable: ReadinessItem = !harvested
    ? { key: 'explorable', status: 'todo', text: 'Explorable: harvest first', tab: 'stores' }
    : store.explorable_problems.length === 0
      ? { key: 'explorable', status: 'ok', text: 'Explorable', tab: 'stores' }
      : { key: 'explorable', status: 'warn', text: 'Not explorable', tab: 'stores' }

  const levelItem = conformance && levelOf(conformance)

  const filters = enabledFilters(fields)
  let filterItem: ReadinessItem
  if (!harvested) filterItem = { key: 'filters', status: 'todo', text: 'Filters: harvest first', tab: 'fields' }
  else if (filters.length === 0) filterItem = { key: 'filters', status: 'info', text: 'No filters', tab: 'fields' }
  else {
    // Bindings are resolved against the active store; a previewed store must
    // also hold the column a column-fed filter reads.
    const columns = new Set((dataset.metadata?.obs_columns ?? []).map((c) => c.name))
    const isSet = (f: AdminField) => {
      const state = filterState(dataset, f)
      if (state.kind === 'constant' || state.kind === 'none') return true
      if (state.kind !== 'auto' && state.kind !== 'set') return false
      return store.is_active || columns.has(state.column.name)
    }
    const set = filters.filter(isSet).length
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
    tab: 'config',
  }
  // Anonymous chat only takes effect on a public dataset with chat on; then it needs a look.
  const anonymous = dataset.anonymous_chat && dataset.chat_enabled && dataset.is_public
  const chatText = [dataset.chat_enabled ? 'Chat on' : 'Chat off', anonymous && 'anonymous', dataset.mcp_enabled && 'MCP']
    .filter(Boolean)
    .join(' · ')
  const chat: ReadinessItem = { key: 'chat', status: anonymous ? 'warn' : 'info', text: chatText, tab: 'config' }

  return [harvest, explorable, ...(levelItem ? [levelItem] : []), filterItem, strata, access, chat]
}

const LEVELS = {
  not_explorable: { status: 'todo', text: `Level: ${levelLabel('not_explorable')}`, next: 'explorable' },
  explorable: { status: 'warn', text: `Level: ${levelLabel('explorable')}`, next: 'described' },
  described: { status: 'warn', text: `Level: ${levelLabel('described')}`, next: 'harmonised' },
  harmonised: { status: 'ok', text: `Level: ${levelLabel('harmonised')}`, next: null },
} as const

/** The level, linked to the tab of the first thing missing for the next level up. */
function levelOf(c: Conformance): ReadinessItem {
  const { status, text, next } = LEVELS[c.level]
  const first = next ? c.missing[next]?.[0] : undefined
  return { key: 'level', status, text, tab: first?.tab ?? 'overview' }
}
