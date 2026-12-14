import { useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button, Input, Space, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  LockOutlined,
  MinusCircleOutlined,
  QuestionCircleOutlined,
  TableOutlined,
  TagsOutlined,
  WarningFilled,
} from '@ant-design/icons'
import { formatCount } from '../../utils/formatCount'
import AddDatasetModal from './AddDatasetModal'
import CollectionGroupedTable, { type GroupedRow } from './CollectionGroupedTable'
import {
  PROBLEMS,
  PROBLEM_HELP,
  asItemGroups,
  datasetHref,
  displayName,
  groupDatasets,
  problemCounts,
  summarise,
  type DatasetGroup,
  type DatasetItemGroup,
  type Problem,
} from './datasetGroups'
import { canEdit, enabledFilters, filterState } from './filterMapping'
import { DANGER, Features, Harvest, PrivateIcon, Strata, WARN, plural } from './statusIcons'
import type { AdminDataset, AdminField } from './types'
import { useAdminContext } from './useAdminData'

const { Text } = Typography


const PROBLEM_ICONS: Record<Problem, ReactNode> = {
  'harvest-error': <WarningFilled />,
  'missing-filters': <TagsOutlined />,
  'not-harvested': <MinusCircleOutlined />,
  'strata-unknown': <QuestionCircleOutlined />,
  'no-strata': <TableOutlined />,
  private: <LockOutlined />,
}

const PROBLEM_LABELS: Record<Problem, string> = {
  'harvest-error': 'Harvest errors',
  'missing-filters': 'Missing filters',
  'not-harvested': 'Not harvested',
  'strata-unknown': 'Strata unknown',
  'no-strata': 'No strata',
  private: 'Private',
}

type Row = GroupedRow<DatasetItemGroup['items'][number], DatasetItemGroup>

const count = (n: number | null | undefined) => (n == null ? '—' : formatCount(n))

function cellsOf(r: Row): number {
  return (r.kind === 'heading' ? r.group.cells : r.item.dataset.metadata?.n_obs) ?? -1
}

const groupHeading = (g: DatasetGroup) => (
  <span>
    <strong data-testid="group-name">{g.name ?? 'No collection'}</strong>{' '}
    <Text type="secondary">· {plural(g.datasets.length, 'dataset')}</Text>
  </span>
)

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

export default function AdminDatasets() {
  const { datasets, collections, fields, status } = useAdminContext()
  const facets = useMemo(() => enabledFilters(fields), [fields])
  const [params] = useSearchParams()
  // ?q= lets the dataset page's collection breadcrumb land on that collection.
  const [query, setQuery] = useState(() => params.get('q') ?? '')
  const [problem, setProblem] = useState<Problem | null>(null)
  const [adding, setAdding] = useState(false)

  const summary = useMemo(() => summarise(datasets), [datasets])
  const counts = useMemo(() => problemCounts(datasets, facets), [datasets, facets])
  const groups = useMemo(
    () => asItemGroups(groupDatasets(datasets, collections, { query, problem }, facets)),
    [datasets, collections, query, problem, facets],
  )

  const columns: ColumnsType<Row> = [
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

  const activeProblems = PROBLEMS.filter((p) => counts[p] > 0)

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Space orientation="vertical" size={8}>
          <Text strong>
            {plural(summary.datasets, 'dataset')} · {formatCount(summary.cells)} cells · {plural(summary.collections, 'collection')}
          </Text>
          {activeProblems.length > 0 && (
            <Space size={[4, 4]} wrap>
              {activeProblems.map((p) => (
                <Tooltip key={p} title={PROBLEM_HELP[p]}>
                  <Button
                    size="small"
                    icon={PROBLEM_ICONS[p]}
                    danger={p === 'harvest-error'}
                    type={problem === p ? 'primary' : 'default'}
                    aria-pressed={problem === p}
                    onClick={() => setProblem(problem === p ? null : p)}
                  >
                    <span>{PROBLEM_LABELS[p]}</span> <strong>{counts[p]}</strong>
                  </Button>
                </Tooltip>
              ))}
            </Space>
          )}
          {problem && <Text type="secondary">{PROBLEM_HELP[problem]}</Text>}
        </Space>
        <Space>
          <Input.Search
            placeholder="Search name, slug or collection"
            allowClear
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ maxWidth: 320 }}
          />
          <Button type="primary" onClick={() => setAdding(true)}>Add dataset</Button>
        </Space>
      </div>
      <AddDatasetModal open={adding} onClose={() => setAdding(false)} />
      <CollectionGroupedTable
        groups={groups}
        columns={columns}
        heading={groupHeading}
        tableLayout="fixed"
        loading={status === 'loading'}
      />
    </Space>
  )
}
