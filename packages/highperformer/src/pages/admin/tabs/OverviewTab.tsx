import type { ReactNode } from 'react'
import { Card, Col, Descriptions, Row, Typography } from 'antd'
import { Link } from 'react-router-dom'
import { formatServerTime } from '../adminFormat'
import { useExpressionDataRows } from '../ExpressionDataRows'
import type { AdminStore } from '../storesApi'
import VersionTag from '../VersionTag'
import type { AdminDataset, AdminDatasource } from '../types'

const { Text } = Typography
const DASH = '—'

// Descriptions reads label/children straight off its direct children, so
// rows go in through `items`, never through a wrapper component.
type Item = { key: string; label: ReactNode; children: ReactNode }

function Section({ title, items, extra, labelWidth = 140 }: { title: ReactNode; items: Item[]; extra?: ReactNode; labelWidth?: number }) {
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
  /** The store the page shows: Storage (with its harvest) and Contents describe it. */
  store: AdminStore
  /** The selected version, shown on the cards that follow it; absent with one version. */
  tagVersion?: number
  /** Called with the updated store after an expression-data change. */
  onStoreChanged?: (store: AdminStore) => void
  /** The Details card, first on the page. */
  details?: ReactNode
  /** Beside the Storage title, e.g. the Refresh metadata button. */
  storageExtra?: ReactNode
  /** The Access & features card: the whole dataset's. */
  access?: ReactNode
  /** The Default view card: the selected version's. */
  defaultView?: ReactNode
}

export default function OverviewTab({ dataset, datasource, store, onStoreChanged, details, storageExtra, tagVersion, access, defaultView }: Props) {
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
    // The harvest: the last attempt, and the last success when that was earlier.
    {
      key: 'harvest',
      label: 'Last harvest',
      children: md ? `${md.status} · ${formatServerTime(md.last_attempt_at) ?? DASH}` : 'never harvested',
    },
    ...(md?.fetched_at && md.fetched_at !== md.last_attempt_at
      ? [{ key: 'success', label: 'Last success', children: formatServerTime(md.fetched_at) ?? DASH }]
      : []),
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
          {md.obs_columns.length} columns (<Link to={`/admin/datasets/${encodeURIComponent(dataset.slug)}?tab=fields`}>see Field mapping</Link>)
        </>
      ) : (
        DASH
      ),
    },
    ...expression.items,
  ]

  return (
    <>
    <Row gutter={[16, 16]}>
      {details && <Col span={24}>{details}</Col>}
      <Col xs={24} lg={12}>
        <Section title={<>Storage<VersionTag version={tagVersion} /></>} items={storage} extra={storageExtra} />
      </Col>
      <Col xs={24} lg={12}>
        <Section title={<>Contents<VersionTag version={tagVersion} /></>} items={contents} extra={expression.editButton} labelWidth={170} />
      </Col>
      {access && <Col xs={24} lg={12}>{access}</Col>}
      {defaultView && <Col xs={24} lg={12}>{defaultView}</Col>}
    </Row>
    </>
  )
}
