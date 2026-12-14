import type { ReactNode } from 'react'
import { Card, Col, Collapse, Descriptions, Row, Typography } from 'antd'
import { Link } from 'react-router-dom'
import { AppConfigSchema } from '../../../config/schema'
import { formatServerTime } from '../adminFormat'
import { useExpressionDataRows } from '../ExpressionDataRows'
import RefreshMetadataButton from '../RefreshMetadataButton'
import { AccessEditor, AddendumEditor, ConfigSwitch, DefaultViewEditor } from './ConfigControls'
import type { AdminStore } from '../storesApi'
import type { AdminDataset, AdminDatasource } from '../types'

const { Text } = Typography
const DASH = '—'
const VIEWER_KEYS = Object.keys(AppConfigSchema.shape)

function summarise(v: unknown): string {
  if (v == null) return 'null'
  if (typeof v === 'object') return Array.isArray(v) ? `[${v.length} items]` : '{…}'
  return String(v)
}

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
}

export default function OverviewTab({ dataset, datasource, store, onStoreChanged, onRefreshed }: Props) {
  const md = store.metadata
  const view = dataset.default_view as Record<string, unknown> | null
  const viewKeys = view ? VIEWER_KEYS.filter((k) => k in view) : []
  const format = [md?.zarr_version != null ? `zarr v${md.zarr_version}` : null, md?.x_dtype, md?.x_encoding]
    .filter(Boolean)
    .join(' · ')
  const url = datasource ? `${datasource.base_url.replace(/\/+$/, '')}/${store.path}` : null

  const access: Item[] = [
    {
      key: 'access',
      label: 'Access',
      children: <AccessEditor dataset={dataset} />,
    },
    { key: 'chat', label: 'Chat', children: <ConfigSwitch dataset={dataset} field="chat_enabled" label="Chat" /> },
    {
      key: 'anon',
      label: 'Anonymous chat',
      children: <ConfigSwitch dataset={dataset} field="anonymous_chat" label="Anonymous chat" />,
    },
    { key: 'mcp', label: 'MCP', children: <ConfigSwitch dataset={dataset} field="mcp_enabled" label="MCP" /> },
    { key: 'addendum', label: 'Prompt addendum', children: <AddendumEditor dataset={dataset} /> },
  ]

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
      children: md ? `${md.obs_columns.length} columns (see Fields)` : DASH,
    },
    ...expression.items,
  ]

  const harvest: Item[] = [
    { key: 'status', label: 'Status', children: md ? md.status : 'never harvested' },
    { key: 'fetched', label: 'Last success', children: formatServerTime(md?.fetched_at) ?? DASH },
    { key: 'attempt', label: 'Last attempt', children: formatServerTime(md?.last_attempt_at) ?? DASH },
  ]

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={12}>
        <Section title="Access & features" items={access} />
      </Col>
      <Col xs={24} lg={12}>
        <Section title="Storage" items={storage} />
      </Col>
      <Col xs={24} lg={12}>
        <Section title="Contents" items={contents} extra={expression.editButton} labelWidth={170} />
      </Col>
      <Col xs={24} lg={12}>
        <Section title="Harvest" items={harvest} extra={store.is_active ? <RefreshMetadataButton dataset={dataset} onRefreshed={onRefreshed} /> : undefined} />
      </Col>
      <Col span={24}>
        <Card size="small" title="Default view">
          <div style={{ marginBottom: 12 }}>
            <DefaultViewEditor dataset={dataset} />
          </div>
          {view == null ? (
            <Text>None (viewer defaults)</Text>
          ) : (
            <>
              <Descriptions
                column={{ xs: 1, md: 2 }}
                size="small"
                colon={false}
                items={viewKeys.map((k) => ({ key: k, label: k, children: summarise(view[k]) }))}
              />
              <Collapse
                size="small"
                style={{ marginTop: 8 }}
                items={[
                  {
                    key: 'raw',
                    label: 'Raw JSON',
                    forceRender: true,
                    children: <pre style={{ margin: 0 }}>{JSON.stringify(view, null, 2)}</pre>,
                  },
                ]}
              />
            </>
          )}
        </Card>
      </Col>
    </Row>
  )
}
