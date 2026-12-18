import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Input, Select, Space, Typography } from 'antd'
import { formatCount } from '../../utils/formatCount'
import AddDatasetModal from './AddDatasetModal'
import CollectionGroupedTable from './CollectionGroupedTable'
import CollectionModal from './CollectionModal'
import { useCoverage } from './conformanceApi'
import { datasetColumns } from './datasetColumns'
import {
  NO_FILTER,
  asItemGroups,
  groupDatasets,
  matchesFilter,
  statusCounts,
  readinessBySlug,
  summarise,
  type DatasetGroup,
  type ReadinessFilter,
} from './datasetGroups'
import { enabledFilters } from './filterMapping'
import { SECTION_KEYS, SECTION_LABEL, statusInfo, type SectionKey, type SectionStatuses } from './readinessSections'
import { plural } from './statusIcons'
import { useAdminContext } from './useAdminData'

const { Text } = Typography

const ANY = '__any'

/** "Any", then each status some dataset has, with how many have it. */
function sectionOptions<K extends SectionKey>(key: K, counts: Record<string, number>) {
  return [
    { value: ANY, label: 'Any' },
    ...Object.entries(counts)
      .filter(([, n]) => n > 0)
      .map(([status, n]) => ({ value: status, label: `${statusInfo(key, status as SectionStatuses[K]).label} (${n})` })),
  ]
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
  const coverage = useCoverage()
  const [params] = useSearchParams()
  // ?q= starts the list searched.
  const [query, setQuery] = useState(() => params.get('q') ?? '')
  const [filter, setFilter] = useState<ReadinessFilter>(NO_FILTER)
  const [adding, setAdding] = useState(false)
  const [addingCollection, setAddingCollection] = useState(false)
  const navigate = useNavigate()
  const heading = useMemo(() => groupHeading((id) => collections.find((c) => c.id === id)?.slug), [collections])

  const summary = useMemo(() => summarise(datasets), [datasets])
  // Each dataset's readiness, worked out once per data change; counts, filtering and the columns all read it.
  const ready = useMemo(() => readinessBySlug(datasets, facets, coverage), [datasets, facets, coverage])
  const counts = useMemo(() => statusCounts(datasets, (d) => ready.get(d.slug)!.statuses), [datasets, ready])
  const filtering = Object.values(filter).some((v) => v != null)
  const groups = useMemo(() => {
    const keep = filtering ? (d: (typeof datasets)[number]) => matchesFilter(d, ready.get(d.slug)!.statuses, filter) : undefined
    return asItemGroups(groupDatasets(datasets, collections, { query, keep, includeEmpty: true }))
  }, [datasets, collections, query, filter, filtering, ready])

  const columns = useMemo(() => datasetColumns(facets, filter, (d) => ready.get(d.slug)!), [facets, filter, ready])
  const set = <K extends keyof ReadinessFilter>(key: K, value: string) =>
    setFilter((f) => ({ ...f, [key]: value === ANY ? null : value }))

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Space orientation="vertical" size={8}>
          <Text strong>
            {plural(summary.datasets, 'dataset')} · {formatCount(summary.cells)} cells · {plural(summary.collections, 'collection')}
          </Text>
          <Space size={[8, 8]} wrap>
            {SECTION_KEYS.map((key) => (
              <Select
                key={key}
                id={`readiness-filter-${key}`}
                size="small"
                aria-label={SECTION_LABEL[key]}
                prefix={`${SECTION_LABEL[key]}:`}
                value={filter[key] ?? ANY}
                onChange={(v: string) => set(key, v)}
                options={sectionOptions(key, counts[key])}
                disabled={key === 'metadata' && !(coverage instanceof Map)}
                popupMatchSelectWidth={false}
                style={{ minWidth: 150 }}
              />
            ))}
            <Select
              id="readiness-filter-access"
              size="small"
              aria-label="Access"
              prefix="Access:"
              value={filter.access ?? ANY}
              onChange={(v: string) => set('access', v)}
              options={[
                { value: ANY, label: 'Any' },
                ...(['public', 'private'] as const)
                  .filter((a) => counts.access[a] > 0)
                  .map((a) => ({ value: a, label: `${a === 'public' ? 'Public' : 'Private'} (${counts.access[a]})` })),
              ]}
              popupMatchSelectWidth={false}
              style={{ minWidth: 120 }}
            />
          </Space>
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
