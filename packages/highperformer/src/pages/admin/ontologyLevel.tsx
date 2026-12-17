import { Tag } from 'antd'

/** The one table of readiness levels: label and tag colour (none = default grey). */
const LEVELS: Record<string, { label: string; color?: string }> = {
  harmonised: { label: 'Harmonised', color: 'green' },
  described: { label: 'Described', color: 'gold' },
  explorable: { label: 'Explorable' },
  not_explorable: { label: 'Not explorable', color: 'red' },
}

export const LEVEL_OPTIONS = Object.entries(LEVELS).map(([value, { label }]) => ({ value, label }))

/** A dataset's readiness level as a coloured tag. */
export function levelTag(level: string) {
  const known = LEVELS[level] ?? LEVELS[level.toLowerCase().replace(/[\s-]+/g, '_')]
  return <Tag color={known?.color}>{known?.label ?? level}</Tag>
}

/** The label of a known level key. */
export function levelLabel(level: string): string {
  return LEVELS[level]?.label ?? level
}
