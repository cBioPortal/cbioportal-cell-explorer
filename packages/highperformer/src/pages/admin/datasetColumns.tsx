import type { ColumnsType } from 'antd/es/table'
import { Link } from 'react-router-dom'
import { Tooltip, Typography } from 'antd'
import { formatCount } from '../../utils/formatCount'
import type { GroupedRow } from './CollectionGroupedTable'
import { datasetHref, displayName, type DatasetItemGroup, type Problem } from './datasetGroups'
import { canEdit, filterState } from './filterMapping'
import { DANGER, Features, Harvest, PrivateIcon, Strata, WARN } from './statusIcons'
import type { AdminDataset, AdminField } from './types'

const { Text } = Typography

export type DatasetRow = GroupedRow<DatasetItemGroup['items'][number], DatasetItemGroup>

const count = (n: number | null | undefined) => (n == null ? '—' : formatCount(n))

function cellsOf(r: DatasetRow): number {
  return (r.kind === 'heading' ? r.group.cells : r.item.dataset.metadata?.n_obs) ?? -1
}

function FilterMarker({ d, facets }: { d: AdminDataset; facets: AdminField[] }) {
  const missing: string[] = []
  const broken: string[] = []
  for (const f of facets) {
    const s = filterState(d, f)
    if (s.kind === 'missing') missing.push(f.label)
    else if (s.kind === 'broken') broken.push(`${f.label} (${s.name})`)
  }
  if (missing.length === 0 && broken.length === 0) return null
  const parts = [
    ...(missing.length ? [`Missing: ${missing.join(', ')}`] : []),
    ...(broken.length ? [`Broken: ${broken.join(', ')}`] : []),
  ]
  const text = parts.join(' · ')
  const tip = canEdit(d) ? text : `${text} · Refresh this dataset's metadata to choose columns.`
  return (
    <Tooltip title={tip}>
      <span
        role="img"
        aria-label={`Filters need attention: ${text}`}
        style={{ color: broken.length ? DANGER : WARN, flexShrink: 0 }}
      >
        ◇
      </span>
    </Tooltip>
  )
}

function NameCell({ d, collection, facets, problem }: { d: AdminDataset; collection: string | null; facets: AdminField[]; problem: Problem | null }) {
  const tip = (
    <div>
      <div>{d.name}</div>
      <code style={{ fontSize: 11 }}>{d.slug}</code>
    </div>
  )
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
      <Tooltip title={tip} placement="topLeft">
        <Link
          to={datasetHref(d.slug, problem)}
          style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}
        >
          {displayName(d.name, collection)}
        </Link>
      </Tooltip>
      <FilterMarker d={d} facets={facets} />
      {!d.is_public && (
        <PrivateIcon d={d} />
      )}
    </div>
  )
}

/** The Datasets list's columns: name (with filter and private markers), cells, genes, features, harvest, strata. */
export function datasetColumns(facets: AdminField[], problem: Problem | null): ColumnsType<DatasetRow> {
  return [
    {
      title: 'Name',
      key: 'name',
      ellipsis: true,
      // Heading rows show groupHeading (passed as `heading` below).
      render: (_, r) => (r.kind === 'item' ? <NameCell d={r.item.dataset} collection={r.group.name} facets={facets} problem={problem} /> : null),
    },
    {
      title: 'Cells',
      key: 'cells',
      width: 90,
      align: 'right',
      sorter: (a, b) => cellsOf(a) - cellsOf(b),
      render: (_, r) =>
        r.kind === 'heading' ? <Text type="secondary">{count(r.group.cells)}</Text> : count(r.item.dataset.metadata?.n_obs),
    },
    {
      title: 'Genes',
      key: 'genes',
      width: 80,
      align: 'right',
      responsive: ['md'],
      render: (_, r) => (r.kind === 'item' ? count(r.item.dataset.metadata?.n_vars) : null),
    },
    {
      title: 'Features',
      key: 'features',
      width: 90,
      responsive: ['md'],
      render: (_, r) => (r.kind === 'item' ? <Features d={r.item.dataset} /> : null),
    },
    {
      title: 'Harvest',
      key: 'harvest',
      width: 76,
      align: 'center',
      render: (_, r) => (r.kind === 'item' ? <Harvest d={r.item.dataset} /> : null),
    },
    {
      title: 'Strata',
      key: 'strata',
      width: 70,
      align: 'center',
      render: (_, r) => (r.kind === 'item' ? <Strata d={r.item.dataset} /> : null),
    },
  ]
}
