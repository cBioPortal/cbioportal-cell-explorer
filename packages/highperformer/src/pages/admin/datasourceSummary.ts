import type { AdminDataset } from './types'

/** Datasets grouped by datasource id, each list sorted by name. */
export function datasetsBySource(datasets: AdminDataset[]): Map<string, AdminDataset[]> {
  const map = new Map<string, AdminDataset[]>()
  for (const d of datasets) {
    const list = map.get(d.datasource_id)
    if (list) list.push(d)
    else map.set(d.datasource_id, [d])
  }
  for (const list of map.values()) list.sort((a, b) => a.name.localeCompare(b.name))
  return map
}
