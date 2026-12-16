import type { Preflight } from './storesApi'

const nValues = (n: number, what: string) => `${n} ${what.replace('values', n === 1 ? 'value' : 'values')}`

/** Warning lines for fields whose values drifted from the value map; nothing when counts are zero. */
export function driftLines(drift: Preflight['drift']): string[] {
  const lines: string[] = []
  for (const d of drift ?? []) {
    if (d.unmapped == null && d.orphaned == null) lines.push(`${d.label}: values have not been recorded for this version.`)
    else {
      if (d.unmapped) lines.push(`${d.label}: ${nValues(d.unmapped, 'new values')} ${d.unmapped === 1 ? 'has' : 'have'} no ontology mapping.`)
      if (d.orphaned) lines.push(`${d.label}: ${nValues(d.orphaned, 'mapped values')} ${d.orphaned === 1 ? 'does' : 'do'} not occur in this version.`)
    }
  }
  return lines
}
