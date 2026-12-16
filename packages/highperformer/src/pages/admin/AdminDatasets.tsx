import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Input, Space, Tooltip, Typography } from 'antd'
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
import CollectionGroupedTable from './CollectionGroupedTable'
import CollectionModal from './CollectionModal'
import { datasetColumns } from './datasetColumns'
import {
  PROBLEMS,
  PROBLEM_HELP,
  asItemGroups,
  groupDatasets,
  problemCounts,
  summarise,
  type DatasetGroup,
  type Problem,
} from './datasetGroups'
import { enabledFilters } from './filterMapping'
import { plural } from './statusIcons'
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

/** A collection's name opens its page; the rest of the heading row folds the group. */
const groupHeading = (slugOf: (id: string) => string | undefined) => (g: DatasetGroup) => {
  const slug = g.id ? slugOf(g.id) : undefined
  return (
    <span>
      <strong data-testid="group-name">
        {slug ? (
          <Link to={`/admin/collections/${slug}`} onClick={(e) => e.stopPropagation()}>{g.name}</Link>
        ) : (
          g.name ?? 'No collection'
        )}
      </strong>{' '}
      <Text type="secondary">· {plural(g.datasets.length, 'dataset')}</Text>
    </span>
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
  const [addingCollection, setAddingCollection] = useState(false)
  const navigate = useNavigate()
  const heading = useMemo(() => groupHeading((id) => collections.find((c) => c.id === id)?.slug), [collections])

  const summary = useMemo(() => summarise(datasets), [datasets])
  const counts = useMemo(() => problemCounts(datasets, facets), [datasets, facets])
  const groups = useMemo(
    () => asItemGroups(groupDatasets(datasets, collections, { query, problem }, facets)),
    [datasets, collections, query, problem, facets],
  )

  const columns = datasetColumns(facets, problem)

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
          <Button onClick={() => setAddingCollection(true)}>Add collection</Button>
          <Button type="primary" onClick={() => setAdding(true)}>Add dataset</Button>
        </Space>
      </div>
      <AddDatasetModal open={adding} onClose={() => setAdding(false)} />
      <CollectionModal
        open={addingCollection}
        onClose={() => setAddingCollection(false)}
        onSaved={(c) => navigate(`/admin/collections/${c.slug}`)}
      />
      <CollectionGroupedTable
        groups={groups}
        columns={columns}
        heading={heading}
        tableLayout="fixed"
        loading={status === 'loading'}
      />
    </Space>
  )
}
