import { Tag } from 'antd'

const LEVELS: Record<string, { label: string; color: string }> = {
  harmonised: { label: 'Harmonised', color: 'green' },
  described: { label: 'Described', color: 'gold' },
  explorable: { label: 'Explorable', color: 'gold' },
  not_explorable: { label: 'Not explorable', color: 'red' },
}

export const LEVEL_OPTIONS = Object.entries(LEVELS).map(([value, { label }]) => ({ value, label }))

/** A dataset's readiness level as a coloured tag. */
export function levelTag(level: string) {
  const known = LEVELS[level] ?? LEVELS[level.toLowerCase().replace(/[\s-]+/g, '_')]
  return <Tag color={known?.color}>{known?.label ?? level}</Tag>
}
