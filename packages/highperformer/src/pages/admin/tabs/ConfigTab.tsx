import { Collapse, Descriptions, Tag } from 'antd'
import { AppConfigSchema } from '../../../config/schema'
import type { AdminDataset } from '../types'

const VIEWER_KEYS = Object.keys(AppConfigSchema.shape)

function summarise(v: unknown): string {
  if (v == null) return 'null'
  if (typeof v === 'object') return Array.isArray(v) ? `[${v.length} items]` : '{…}'
  return String(v)
}

function Flag({ label, on }: { label: string; on: boolean }) {
  return (
    <Descriptions.Item label={label}>
      <Tag color={on ? 'green' : undefined}>{on ? 'on' : 'off'}</Tag>
    </Descriptions.Item>
  )
}

export default function ConfigTab({ dataset }: { dataset: AdminDataset }) {
  const view = dataset.default_view as Record<string, unknown> | null
  const keys = view ? VIEWER_KEYS.filter((k) => k in view) : []

  return (
    <>
      <Descriptions bordered column={1} size="small">
        <Flag label="Chat" on={dataset.chat_enabled} />
        <Flag label="Anonymous chat" on={dataset.anonymous_chat} />
        <Flag label="MCP" on={dataset.mcp_enabled} />
        <Descriptions.Item label="Prompt addendum">
          {dataset.prompt_addendum ? (
            <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{dataset.prompt_addendum}</pre>
          ) : (
            'None'
          )}
        </Descriptions.Item>
      </Descriptions>
      <h4 style={{ marginTop: 16 }}>Default view</h4>
      {view == null ? (
        <p>None (viewer defaults)</p>
      ) : (
        <>
          <Descriptions bordered column={1} size="small">
            {keys.map((k) => (
              <Descriptions.Item key={k} label={k}>{summarise(view[k])}</Descriptions.Item>
            ))}
          </Descriptions>
          <Collapse
            style={{ marginTop: 12 }}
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
    </>
  )
}
