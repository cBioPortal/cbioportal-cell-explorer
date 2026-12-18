import type { CellValue } from '@cbioportal-cell-explorer/zarrstore'

/** How one decoded value prints: the cell text, the full stored value on hover, and whether it is muted. */
export interface FormattedCell {
  text: string
  title?: string
  muted?: boolean
}

/** Missing is a muted null; NaN and infinities are real values; 64-bit integers stay exact. */
export function formatCell(value: CellValue): FormattedCell {
  if (value === null) return { text: 'null', muted: true }
  if (typeof value === 'object') return { text: `code ${value.outOfRange} (no category)`, muted: true }
  if (typeof value === 'bigint' || typeof value === 'boolean' || typeof value === 'string') return { text: String(value) }
  if (Number.isNaN(value)) return { text: 'NaN' }
  if (value === Infinity) return { text: 'Inf' }
  if (value === -Infinity) return { text: '-Inf' }
  if (Number.isInteger(value)) return { text: String(value) }
  const text = String(Number(value.toPrecision(6)))
  const full = String(value)
  return text === full ? { text } : { text, title: full }
}
