import type { AdminDataset } from './types'

export type Speed = 'instant' | 'fast' | 'slow'

export interface ColumnSpeed {
  name: string
  speed: Speed
  reason: string
}

const ORDER: Record<Speed, number> = { instant: 0, fast: 1, slow: 2 }

/**
 * How fast grouped questions on each categorical column are answered.
 *
 * Mirrors the chat tools' routing (cell-explorer-py
 * `cell-explorer-agent/src/cell_explorer_agent/tools/data/compare.py`,
 * `markers.py`, `genes.py`): a coarse table whose axes are exactly the
 * column → instant; the column is an atomic axis → fast (summed from the
 * atomic table); otherwise the tool scans the raw matrix. The chat session
 * only hands strata to the tools when the dataset has at least one coarse table
 * (api `services/chat_session.py`), so without one everything is a raw scan.
 * Keep the two in step.
 */
export function columnSpeeds(d: AdminDataset): ColumnSpeed[] {
  const strata = d.metadata?.strata
  if (!d.metadata || strata == null) return []
  const atomicAxes = new Set(strata.atomic?.axes ?? [])
  const shortcuts = new Set(strata.coarse.filter((c) => c.axes.length === 1).map((c) => c.axes[0]))
  const hasStrata = strata.atomic != null || strata.coarse.length > 0
  const chatLoadsStrata = strata.coarse.length > 0

  return d.metadata.obs_columns
    .filter((c) => c.dtype === 'categorical')
    .map((c): ColumnSpeed => {
      if (hasStrata && !chatLoadsStrata) {
        return { name: c.name, speed: 'slow', reason: 'No shortcut tables; chat does not use strata for this dataset' }
      }
      if (shortcuts.has(c.name)) return { name: c.name, speed: 'instant', reason: 'Read from a shortcut table' }
      if (atomicAxes.has(c.name)) return { name: c.name, speed: 'fast', reason: 'Aggregated from the grouping table' }
      return {
        name: c.name,
        speed: 'slow',
        reason: hasStrata ? 'Not a grouping column; reads the raw data' : 'No strata tables; reads the raw data',
      }
    })
    .sort((a, b) => ORDER[a.speed] - ORDER[b.speed] || a.name.localeCompare(b.name))
}
