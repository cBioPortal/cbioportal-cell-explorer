import type { ReactNode } from 'react'
import { Card, Col, Collapse, Descriptions, Row, Typography } from 'antd'
import { AppConfigSchema } from '../../../config/schema'
import { AccessEditor, AddendumEditor, ConfigSwitch, DefaultViewEditor, PrimaryEditor } from './ConfigControls'
import RemoveDataset from '../RemoveDataset'
import type { AdminDataset } from '../types'

const { Text } = Typography
const VIEWER_KEYS = Object.keys(AppConfigSchema.shape)

function summarise(v: unknown): string {
  if (v == null) return 'null'
  if (typeof v === 'object') return Array.isArray(v) ? `[${v.length} items]` : '{…}'
  return String(v)
}

type Item = { key: string; label: ReactNode; children: ReactNode }

/** How the dataset is offered: who can open it, chat and MCP, and the view it opens with. */
export default function ConfigTab({ dataset }: { dataset: AdminDataset }) {
  const view = dataset.default_view as Record<string, unknown> | null
  const viewKeys = view ? VIEWER_KEYS.filter((k) => k in view) : []

  const access: Item[] = [
    { key: 'access', label: 'Access', children: <AccessEditor dataset={dataset} /> },
    { key: 'chat', label: 'Chat', children: <ConfigSwitch dataset={dataset} field="chat_enabled" label="Chat" /> },
    { key: 'anon', label: 'Anonymous chat', children: <ConfigSwitch dataset={dataset} field="anonymous_chat" label="Anonymous chat" /> },
    { key: 'mcp', label: 'MCP', children: <ConfigSwitch dataset={dataset} field="mcp_enabled" label="MCP" /> },
    { key: 'primary', label: 'Primary data', children: <PrimaryEditor dataset={dataset} /> },
    { key: 'addendum', label: 'Prompt addendum', children: <AddendumEditor dataset={dataset} /> },
  ]

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={12}>
        <Card size="small" title="Access & features" style={{ height: '100%' }}>
          <Descriptions column={1} size="small" colon={false} items={access} styles={{ label: { width: 140, whiteSpace: 'nowrap', paddingRight: 12 } }} />
        </Card>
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
      <Col span={24}>
        <Card size="small" title="Remove dataset">
          <RemoveDataset dataset={dataset} />
        </Card>
      </Col>
    </Row>
  )
}
