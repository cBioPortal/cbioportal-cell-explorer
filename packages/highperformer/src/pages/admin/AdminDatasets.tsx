import { useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button, Input, Space, Table, Tooltip, Typography } from 'antd'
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
import {
  PROBLEMS,
  displayName,
  groupDatasets,
  problemCounts,
  summarise,
  type DatasetGroup,
  type Problem,
} from './datasetGroups'
import { canEdit, filterState } from './filterMapping'
import { DANGER, Features, Harvest, PrivateIcon, Strata, WARN, plural } from './statusIcons'
import type { AdminDataset, FacetDefinition } from './types'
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

type Row =
  | { key: string; kind: 'group'; group: DatasetGroup; children: Row[] }
  | { key: string; kind: 'dataset'; dataset: AdminDataset; collection: string | null }

const groupKey = (g: DatasetGroup) => `group:${g.id ?? 'none'}`
const count = (n: number | null | undefined) => (n == null ? '—' : formatCount(n))

function cellsOf(r: Row): number {
  return (r.kind === 'group' ? r.group.cells : r.dataset.metadata?.n_obs) ?? -1
}

function FilterMarker({ d, facets }: { d: AdminDataset; facets: FacetDefinition[] }) {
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

function NameCell({ d, collection, facets }: { d: AdminDataset; collection: string | null; facets: FacetDefinition[] }) {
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
          to={`/admin/datasets/${d.slug}`}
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
  const { datasets, collections, facets, status } = useAdminContext()
  const [params] = useSearchParams()
  // ?q= lets the dataset page's collection breadcrumb land on that collection.
  const [query, setQuery] = useState(() => params.get('q') ?? '')
  const [problem, setProblem] = useState<Problem | null>(null)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const summary = useMemo(() => summarise(datasets), [datasets])
  const counts = useMemo(() => problemCounts(datasets, facets), [datasets, facets])
  const groups = useMemo(
    () => groupDatasets(datasets, collections, { query, problem }, facets),
    [datasets, collections, query, problem, facets],
  )

  const rows: Row[] = groups.map((g) => ({
    key: groupKey(g),
    kind: 'group',
    group: g,
    children: g.datasets.map((d) => ({ key: d.id, kind: 'dataset', dataset: d, collection: g.name })),
  }))
  const expandedRowKeys = rows.map((r) => r.key).filter((k) => !collapsed.has(k))

  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const columns: ColumnsType<Row> = [
    {
      title: 'Name',
      key: 'name',
      ellipsis: true,
      render: (_, r) =>
        r.kind === 'group' ? (
          <span>
            <strong data-testid="group-name">{r.group.name ?? 'No collection'}</strong>{' '}
            <Text type="secondary">· {plural(r.group.datasets.length, 'dataset')}</Text>
          </span>
        ) : (
          <NameCell d={r.dataset} collection={r.collection} facets={facets} />
        ),
    },
    {
      title: 'Cells',
      key: 'cells',
      width: 90,
      align: 'right',
      sorter: (a, b) => cellsOf(a) - cellsOf(b),
      render: (_, r) => (r.kind === 'group' ? <Text type="secondary">{count(r.group.cells)}</Text> : count(r.dataset.metadata?.n_obs)),
    },
    {
      title: 'Genes',
      key: 'genes',
      width: 80,
      align: 'right',
      responsive: ['md'],
      render: (_, r) => (r.kind === 'dataset' ? count(r.dataset.metadata?.n_vars) : null),
    },
    {
      title: 'Features',
      key: 'features',
      width: 90,
      responsive: ['md'],
      render: (_, r) => (r.kind === 'dataset' ? <Features d={r.dataset} /> : null),
    },
    {
      title: 'Harvest',
      key: 'harvest',
      width: 76,
      align: 'center',
      render: (_, r) => (r.kind === 'dataset' ? <Harvest d={r.dataset} /> : null),
    },
    {
      title: 'Strata',
      key: 'strata',
      width: 70,
      align: 'center',
      render: (_, r) => (r.kind === 'dataset' ? <Strata d={r.dataset} /> : null),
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
                <Button
                  key={p}
                  size="small"
                  icon={PROBLEM_ICONS[p]}
                  danger={p === 'harvest-error'}
                  type={problem === p ? 'primary' : 'default'}
                  aria-pressed={problem === p}
                  onClick={() => setProblem(problem === p ? null : p)}
                >
                  <span>{PROBLEM_LABELS[p]}</span> <strong>{counts[p]}</strong>
                </Button>
              ))}
            </Space>
          )}
        </Space>
        <Input.Search
          placeholder="Search name, slug or collection"
          allowClear
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 320 }}
        />
      </div>
      <Table<Row>
        rowKey="key"
        size="small"
        tableLayout="fixed"
        loading={status === 'loading'}
        columns={columns}
        dataSource={rows}
        pagination={false}
        indentSize={12}
        // Group rows expand from anywhere on the row; dataset rows have no
        // children, so a click there only follows the name link.
        expandable={{ expandedRowKeys, expandRowByClick: true, onExpand: (_, r) => toggle(r.key) }}
        onRow={(r) => (r.kind === 'group' ? { style: { background: '#fafafa', cursor: 'pointer' } } : {})}
      />
    </Space>
  )
}
