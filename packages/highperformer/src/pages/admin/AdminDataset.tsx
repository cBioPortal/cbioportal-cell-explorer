import { Alert, Space, Tabs, Typography } from 'antd'
import { ExportOutlined } from '@ant-design/icons'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { formatCount } from '../../utils/formatCount'
import BackLink from './BackLink'
import { collectionName, harvestState, relativeTime, strataState } from './adminFormat'
import { displayName } from './datasetGroups'
import { Features, Harvest, PrivateIcon, Strata, plural, rolesText } from './statusIcons'
import { DescriptionEditor, NameEditor } from './tabs/ConfigControls'
import OverviewTab from './tabs/OverviewTab'
import PerformanceTab from './tabs/PerformanceTab'
import StorageTab from './tabs/StorageTab'
import { StoresTabLoader } from './tabs/StoresTab'
import StrataTab from './tabs/StrataTab'
import TagsTab from './tabs/TagsTab'
import type { AdminDataset as Dataset } from './types'
import { useAdminContext } from './useAdminData'

const { Text, Title } = Typography

const TAB_KEYS = ['overview', 'tags', 'strata', 'storage', 'performance', 'stores']
// Links from before Info and Config merged into Overview.
const OLD_TABS: Record<string, string> = { info: 'overview', config: 'overview' }

const SEP = <Text type="secondary">·</Text>

function HarvestText({ d }: { d: Dataset }) {
  const h = harvestState(d.metadata)
  if (h.kind === 'unknown') return <Text type="warning">Never harvested</Text>
  if (h.kind === 'error') return <Text type="danger">Harvest failed {relativeTime(h.at)}</Text>
  return <Text type="secondary">harvested {relativeTime(h.at)}</Text>
}

function StrataText({ d }: { d: Dataset }) {
  if (harvestState(d.metadata).kind !== 'ok') return null
  const state = strataState(d.metadata)
  if (state === 'none') return <Text type="secondary">no strata</Text>
  if (state === 'unknown') return <Text type="warning">strata unknown</Text>
  const s = d.metadata!.strata!
  return <Text type="secondary">{plural((s.atomic ? 1 : 0) + s.coarse.length, 'strata table')}</Text>
}

function Header({ dataset, collection }: { dataset: Dataset; collection: string | null }) {
  const md = dataset.metadata
  const harvested = harvestState(md).kind === 'ok'
  return (
    <div data-testid="dataset-header" style={{ marginBottom: 8 }}>
      <BackLink to="/admin" label="Datasets" />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
        <NameEditor dataset={dataset}>
          <Title level={4} style={{ margin: 0 }}>
            {displayName(dataset.name, collection)}
            {!dataset.is_public && (
              <span style={{ fontSize: 16, marginLeft: 8 }}>
                <PrivateIcon d={dataset} />
              </span>
            )}
          </Title>
        </NameEditor>
        <Link to={`/view?dataset=${encodeURIComponent(dataset.slug)}`}>
          <span>Open in viewer</span> <ExportOutlined />
        </Link>
      </div>
      <Space size={8} wrap style={{ marginTop: 4, display: 'flex' }}>
        {collection ? (
          <Link to={`/admin?q=${encodeURIComponent(collection)}`}>{collection}</Link>
        ) : (
          <Text type="secondary">No collection</Text>
        )}
        {SEP}
        <Text type="secondary" code copyable style={{ fontSize: 12 }}>
          {dataset.slug}
        </Text>
      </Space>
      <div style={{ marginTop: 8 }}>
        <DescriptionEditor dataset={dataset} />
      </div>
      <Space size={8} wrap style={{ marginTop: 8, display: 'flex' }}>
        {md?.n_obs != null && <Text>{formatCount(md.n_obs)} cells</Text>}
        {md?.n_vars != null && (
          <>
            {SEP}
            <Text>{formatCount(md.n_vars)} genes</Text>
          </>
        )}
        {md && SEP}
        <Space size={4}>
          <Harvest d={dataset} />
          <HarvestText d={dataset} />
        </Space>
        {harvested && (
          <>
            {SEP}
            <Space size={4}>
              {/* The list's strata indicator reads "none" when there are none; the text below already says so. */}
              {strataState(md) !== 'none' && <Strata d={dataset} />}
              <StrataText d={dataset} />
            </Space>
          </>
        )}
        {!dataset.is_public && (
          <>
            {SEP}
            <Text type="warning">Private · {rolesText(dataset)}</Text>
          </>
        )}
        {(dataset.chat_enabled || dataset.anonymous_chat || dataset.mcp_enabled) && (
          <>
            {SEP}
            <Features d={dataset} />
          </>
        )}
      </Space>
    </div>
  )
}

export default function AdminDataset() {
  const { slug } = useParams<{ slug: string }>()
  const { datasets, collections, datasources } = useAdminContext()
  const [params, setParams] = useSearchParams()
  const dataset = datasets.find((d) => d.slug === slug)

  if (!dataset) {
    return (
      <div>
        <p>No dataset with slug {slug}</p>
        <Link to="/admin">Back to datasets</Link>
      </div>
    )
  }

  const requested = params.get('tab') ?? 'overview'
  const mapped = OLD_TABS[requested] ?? requested
  const active = TAB_KEYS.includes(mapped) ? mapped : 'overview'

  const datasource = datasources.find((d) => d.id === dataset.datasource_id)
  const collection = collectionName(dataset.collection_id, collections)
  const harvest = harvestState(dataset.metadata)

  const items = [
    { key: 'overview', label: 'Overview', children: <OverviewTab dataset={dataset} datasource={datasource} /> },
    { key: 'tags', label: 'Tags', children: <TagsTab dataset={dataset} /> },
    {
      key: 'strata',
      label: 'Strata',
      children: datasource ? <StrataTab dataset={dataset} datasource={datasource} /> : <p>Datasource not found</p>,
    },
    {
      key: 'storage',
      label: 'Storage',
      children: datasource ? <StorageTab dataset={dataset} datasource={datasource} /> : <p>Datasource not found</p>,
    },
    { key: 'performance', label: 'Performance', children: <PerformanceTab dataset={dataset} /> },
    { key: 'stores', label: 'Stores', children: <StoresTabLoader slug={dataset.slug} datasources={datasources} /> },
  ]

  return (
    <div>
      <Header key={`header-${dataset.slug}`} dataset={dataset} collection={collection} />
      {harvest.kind === 'error' && (
        <Alert type="error" showIcon title="Harvest failed" description={harvest.error} style={{ margin: '12px 0' }} />
      )}
      <Tabs
        key={`tabs-${dataset.slug}`}
        activeKey={active}
        onChange={(key) => setParams({ tab: key }, { replace: true })}
        items={items}
      />
    </div>
  )
}
