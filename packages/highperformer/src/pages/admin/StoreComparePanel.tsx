import { useEffect, useState, type ReactNode } from 'react'
import { Card, Descriptions, Typography } from 'antd'
import InactiveStoreActions from './InactiveStoreActions'
import type { StageInfo } from './storeStage'
import { compareStores, type Change } from './storeCompare'
import { preflightStore, type AdminStore } from './storesApi'
import type { AdminField } from './types'

const { Text } = Typography

interface Props {
  slug: string
  active: AdminStore
  candidate: AdminStore
  fields: AdminField[]
  /** The candidate's stage, for the Make live confirm. */
  info: StageInfo
  onActivated: () => void
}

const num = (n: number | null) => (n == null ? '—' : n.toLocaleString())
const change = (c: Change<number | null>) => (c.from === c.to ? null : `${num(c.from)} → ${num(c.to)}`)

function Lines({ items, danger }: { items: string[]; danger?: boolean }) {
  return (
    <div>
      {items.map((x) => (
        <div key={x}>
          <Text type={danger ? 'danger' : undefined}>{x}</Text>
        </div>
      ))}
    </div>
  )
}

/** The selected version against the live one: what changes for visitors if it is made live. */
export default function StoreComparePanel({ slug, active, candidate, fields, info, onActivated }: Props) {
  const diff = compareStores(active, candidate, fields)
  const [warnings, setWarnings] = useState<string[] | null>(null)
  const [warningsError, setWarningsError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    setWarnings(null)
    setWarningsError(null)
    void preflightStore(slug, candidate.id).then((r) => {
      if (!live) return
      if ('error' in r) setWarningsError(r.error)
      else setWarnings(r.data.warnings)
    })
    return () => {
      live = false
    }
  }, [slug, candidate.id])

  const items: { key: string; label: string; children: ReactNode }[] = []
  if (diff.kind === 'diff') {
    const cells = change(diff.cells)
    const genes = change(diff.genes)
    const added = (x: { added: string[]; removed: string[] }) => [...x.added.map((a) => `+ ${a}`), ...x.removed.map((r) => `− ${r}`)]
    if (cells) items.push({ key: 'cells', label: 'Cells', children: cells })
    if (genes) items.push({ key: 'genes', label: 'Genes', children: genes })
    if (added(diff.embeddings).length) items.push({ key: 'emb', label: 'Embeddings', children: <Lines items={added(diff.embeddings)} /> })
    if (added(diff.obsColumns).length) items.push({ key: 'obs', label: 'Obs columns', children: <Lines items={added(diff.obsColumns)} /> })
    if (diff.lostFields.length)
      items.push({ key: 'fields', label: 'Fields losing their source', children: <Lines danger items={diff.lostFields.map((f) => `${f.label}: ${f.column}`)} /> })
    if (diff.switchedFields.length)
      items.push({ key: 'switched', label: 'Fields switching source', children: <Lines items={diff.switchedFields.map((f) => `${f.label}: ${f.from} → ${f.to}`)} /> })
    if (diff.descriptors.length)
      items.push({
        key: 'desc',
        label: 'Descriptors',
        children: <Lines items={diff.descriptors.map((d) => `${d.key}: ${d.from ?? '—'} → ${d.to ?? '—'}`)} />,
      })
  }
  items.push({
    key: 'view',
    label: 'Default view',
    children: warningsError ? (
      <Text type="danger">{warningsError}</Text>
    ) : warnings == null ? (
      <Text type="secondary">Checking…</Text>
    ) : warnings.length ? (
      <Lines items={warnings} />
    ) : candidate.default_view == null ? (
      // The draft's own view: without one, it opens with the viewer's defaults.
      'None (viewer defaults)'
    ) : (
      'No problems'
    ),
  })
  items.push({
    key: 'explorable',
    label: 'Opens in viewer',
    children: candidate.explorable_problems.length ? <Lines danger items={candidate.explorable_problems} /> : <Text type="success">✓</Text>,
  })

  return (
    <Card
      size="small"
      title={`v${candidate.version} compared with live (v${active.version})`}
      extra={<InactiveStoreActions slug={slug} store={candidate} info={info} liveVersion={active.version} onActivated={onActivated} />}
      style={{ marginBottom: 16 }}
    >
      {diff.kind === 'unharvested' ? (
        <Text type="secondary">Can't compare until both stores are harvested. Use Refresh on the store.</Text>
      ) : (
        items.length === 2 && <Text type="secondary">Same as live.</Text>
      )}
      <Descriptions size="small" column={1} items={items} />
    </Card>
  )
}
