import type { ReactNode } from 'react'
import { Card, Descriptions, Typography } from 'antd'
import { compareStores, type Change } from './storeCompare'
import type { AdminStore } from './storesApi'
import type { AdminField } from './types'

const { Text } = Typography

interface Props {
  active: AdminStore
  candidate: AdminStore
  fields: AdminField[]
}

const num = (n: number | null) => (n == null ? '—' : n.toLocaleString())
const change = (c: Change<number | null>) => (c.from === c.to ? null : `${num(c.from)} → ${num(c.to)}`)

/** A line's colour in a diff: additions ("+ …") green, removals ("− …") red, like a code diff. */
const diffType = (x: string) => (x.startsWith('+ ') ? 'success' : x.startsWith('− ') ? 'danger' : undefined)

/** One line per item; red when `danger`, or coloured as a diff when `diff`. */
function Lines({ items, danger, diff }: { items: string[]; danger?: boolean; diff?: boolean }) {
  return (
    <div>
      {items.map((x) => (
        <div key={x}>
          <Text type={danger ? 'danger' : diff ? diffType(x) : undefined}>{x}</Text>
        </div>
      ))}
    </div>
  )
}

/** The selected version against the live one: what changes for visitors if it is made live. */
export default function StoreComparePanel({ active, candidate, fields }: Props) {
  const diff = compareStores(active, candidate, fields)

  const items: { key: string; label: string; children: ReactNode }[] = []
  if (diff.kind === 'diff') {
    const cells = change(diff.cells)
    const genes = change(diff.genes)
    const added = (x: { added: string[]; removed: string[] }) => [...x.added.map((a) => `+ ${a}`), ...x.removed.map((r) => `− ${r}`)]
    if (cells) items.push({ key: 'cells', label: 'Cells', children: cells })
    if (genes) items.push({ key: 'genes', label: 'Genes', children: genes })
    if (added(diff.embeddings).length) items.push({ key: 'emb', label: 'Embeddings', children: <Lines diff items={added(diff.embeddings)} /> })
    if (added(diff.obsColumns).length) items.push({ key: 'obs', label: 'Cell metadata columns', children: <Lines diff items={added(diff.obsColumns)} /> })
    if (diff.lostFields.length)
      items.push({ key: 'fields', label: 'Fields that would have no column assigned', children: <Lines danger items={diff.lostFields.map((f) => `${f.label}: ${f.column}`)} /> })
    if (diff.switchedFields.length)
      items.push({ key: 'switched', label: 'Fields that would read from something else', children: <Lines items={diff.switchedFields.map((f) => `${f.label}: ${f.from} → ${f.to}`)} /> })
    if (diff.descriptors.length)
      items.push({
        key: 'desc',
        label: 'Descriptors',
        children: <Lines items={diff.descriptors.map((d) => `${d.key}: ${d.from ?? '—'} → ${d.to ?? '—'}`)} />,
      })
  }
  // This version's own default view: without one, it opens with the viewer's defaults.
  items.push({ key: 'view', label: 'Default view', children: candidate.default_view == null ? 'None (viewer defaults)' : 'Custom' })
  return (
    <Card
      size="small"
      title={
        <span data-testid="compare-title">
          Version {candidate.version} compared with Version {active.version}
        </span>
      }
      style={{ marginBottom: 16 }}
    >
      {diff.kind === 'unharvested' ? (
        <Text type="secondary">The versions cannot be compared until both have been harvested. Use Refresh on the version that has not been harvested.</Text>
      ) : (
        items.length === 1 && <Text type="secondary">Same as live.</Text>
      )}
      <Descriptions size="small" column={1} items={items} />
    </Card>
  )
}
