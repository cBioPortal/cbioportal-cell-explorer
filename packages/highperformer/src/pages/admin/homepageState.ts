import { NOT_ANNOTATED, isDiscriminating } from '../../utils/facets'
import { bindingFor, filterState } from './filterMapping'
import { plural } from './statusIcons'
import type { AdminDataset, AdminField } from './types'

export type HomepageState =
  | { kind: 'shown'; values: number; datasets: number }
  | { kind: 'one-value'; value: string }
  | { kind: 'no-values' }

/** The values a dataset offers a field: its column's recorded values, or its constant. */
export function fieldValues(d: AdminDataset, f: AdminField): string[] {
  // A constant needs no harvest: the public filter values count it either way.
  const b = bindingFor(d, f.key)
  if (b?.state === 'constant' && b.constant != null && b.problem == null) return [b.constant]
  const s = filterState(d, f)
  if (s.kind === 'auto' || s.kind === 'set') return s.column.values ?? []
  if (s.kind === 'constant') return [s.value]
  return []
}

/** Whether the homepage would show this filter, by the homepage's own rule (`isDiscriminating`). */
export function homepageState(datasets: AdminDataset[], f: AdminField): HomepageState {
  const counts = new Map<string, number>()
  let withValues = 0
  for (const d of datasets) {
    const values = fieldValues(d, f)
    if (values.length) withValues++
    for (const v of values.length ? values : [NOT_ANNOTATED]) counts.set(v, (counts.get(v) ?? 0) + 1)
  }
  const real = [...counts.keys()].filter((v) => v !== NOT_ANNOTATED)
  if (isDiscriminating(counts)) return { kind: 'shown', values: real.length, datasets: withValues }
  return real.length === 1 ? { kind: 'one-value', value: real[0] } : { kind: 'no-values' }
}

export function homepageText(s: HomepageState): string {
  if (s.kind === 'shown') return `Shown · ${plural(s.values, 'value')} · ${plural(s.datasets, 'dataset')}`
  if (s.kind === 'one-value') return `Hidden: only one value (${s.value})`
  return 'Hidden: no dataset has values'
}
