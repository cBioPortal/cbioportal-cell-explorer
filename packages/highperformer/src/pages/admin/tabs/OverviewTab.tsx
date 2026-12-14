import type { ReactNode } from 'react'
import { Card, Col, Descriptions, Row, Typography } from 'antd'
import { Link } from 'react-router-dom'
import { formatServerTime } from '../adminFormat'
import { useExpressionDataRows } from '../ExpressionDataRows'
import RefreshMetadataButton from '../RefreshMetadataButton'
import ReadinessStrip from '../ReadinessStrip'
import type { ReadinessItem } from '../readiness'
import type { InspectSection } from './InspectTab'
import type { AdminStore } from '../storesApi'
import type { AdminDataset, AdminDatasource } from '../types'

const { Text } = Typography
const DASH = '—'

// Descriptions reads label/children straight off its direct children, so
// rows go in through `items`, never through a wrapper component.
type Item = { key: string; label: ReactNode; children: ReactNode }

function Section({ title, items, extra, labelWidth = 140 }: { title: string; items: Item[]; extra?: ReactNode; labelWidth?: number }) {
  return (
    <Card size="small" title={title} extra={extra} style={{ height: '100%' }}>
      <Descriptions column={1} size="small" colon={false} items={items} styles={{ label: { width: labelWidth, whiteSpace: 'nowrap', paddingRight: 12 } }} />
    </Card>
  )
}

const list = (xs: string[] | undefined) => (xs && xs.length ? xs.join(', ') : DASH)

interface Props {
  dataset: AdminDataset
  datasource: AdminDatasource | undefined
  /** The store the page shows: Storage, Contents and Harvest describe it. */
  store: AdminStore
  /** Called with the updated store after an expression-data change. */
  onStoreChanged?: (store: AdminStore) => void
  /** Called after a metadata refresh, so the page reloads its stores. */
  onRefreshed?: () => void
  /** What is done and what is left, shown above the cards. */
  readiness?: ReadinessItem[]
  onOpen?: (tab: string, section?: InspectSection) => void
}

export default function OverviewTab({ dataset, datasource, store, onStoreChanged, onRefreshed, readiness, onOpen }: Props) {
  const md = store.metadata
  const format = [md?.zarr_version != null ? `zarr v${md.zarr_version}` : null, md?.x_dtype, md?.x_encoding]
    .filter(Boolean)
    .join(' · ')
  const url = datasource ? `${datasource.base_url.replace(/\/+$/, '')}/${store.path}` : null

  const storage: Item[] = [
    { key: 'source', label: 'Datasource', children: datasource ? <Link to={`/admin/datasources?open=${encodeURIComponent(datasource.id)}`}>{datasource.name}</Link> : DASH },
    {
      key: 'url',
      label: 'URL',
      children: url ? (
        <Text copyable style={{ wordBreak: 'break-all' }}>{url}</Text>
      ) : (
        <Text copyable>{store.path}</Text>
      ),
    },
    { key: 'format', label: 'Format', children: format || DASH },
  ]

  const expression = useExpressionDataRows(dataset.slug, store, (s) => onStoreChanged?.(s))
  const contents: Item[] = [
    { key: 'obsm', label: 'Embeddings', children: list(md?.obsm_keys) },
    { key: 'layers', label: 'Layers', children: list(md?.layers) },
    {
      key: 'obs',
      label: 'Cell metadata',
      children: md ? (
        <>
          {md.obs_columns.length} columns (<Link to={`/admin/datasets/${encodeURIComponent(dataset.slug)}?tab=fields`}>see Fields</Link>)
        </>
      ) : (
        DASH
      ),
    },
    ...expression.items,
  ]

  const harvest: Item[] = [
    { key: 'status', label: 'Status', children: md ? md.status : 'never harvested' },
    { key: 'fetched', label: 'Last success', children: formatServerTime(md?.fetched_at) ?? DASH },
    { key: 'attempt', label: 'Last attempt', children: formatServerTime(md?.last_attempt_at) ?? DASH },
  ]

  return (
    <>
    {readiness && <ReadinessStrip items={readiness} onOpen={(tab, section) => onOpen?.(tab, section)} />}
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={12}>
        <Section title="Storage" items={storage} />
      </Col>
      <Col xs={24} lg={12}>
        <Section title="Contents" items={contents} extra={expression.editButton} labelWidth={170} />
      </Col>
      <Col xs={24} lg={12}>
        <Section title="Harvest" items={harvest} extra={store.is_active ? <RefreshMetadataButton dataset={dataset} onRefreshed={onRefreshed} /> : undefined} />
      </Col>
    </Row>
    </>
  )
}
