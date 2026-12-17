import { Tag } from 'antd'

/** The one table of readiness levels, highest first (the filter lists them in this order): label, meaning and tag colour (none = default grey). */
const LEVELS: Record<string, { label: string; meaning: string; color?: string }> = {
  harmonised: {
    label: 'Ontology mapped',
    meaning: 'Every value of those five fields is confirmed against an ontology, using current (not deprecated) terms.',
    color: 'green',
  },
  described: {
    label: 'Core fields linked',
    meaning: 'Cell type, tissue, disease, assay and organism are linked, and gene symbols are known.',
    color: 'gold',
  },
  explorable: { label: 'Opens in viewer', meaning: 'Harvested, with cells, genes, an expression matrix and a 2-D embedding.' },
  not_explorable: { label: "Can't open", meaning: "Fails a basic check, so it can't open in the viewer.", color: 'red' },
}

/** The levels a dataset climbs, in order. */
export const LADDER = ['explorable', 'described', 'harmonised'] as const

export const LEVEL_OPTIONS = Object.entries(LEVELS).map(([value, { label }]) => ({ value, label }))

/** A dataset's readiness level as a coloured tag. */
export function levelTag(level: string) {
  const known = LEVELS[level] ?? LEVELS[level.toLowerCase().replace(/[\s-]+/g, '_')]
  return <Tag color={known?.color}>{known?.label ?? level}</Tag>
}

/** What a known level key means. */
export function levelMeaning(level: string): string {
  return LEVELS[level]?.meaning ?? ''
}

/** The label of a known level key. */
export function levelLabel(level: string): string {
  return LEVELS[level]?.label ?? level
}
