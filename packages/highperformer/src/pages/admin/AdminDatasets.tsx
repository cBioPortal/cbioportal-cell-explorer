import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Input, Space, Table, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { formatCount } from '../../utils/formatCount'
import { collectionName, harvestState, strataState } from './adminFormat'
import type { AdminDataset } from './types'
import { useAdminContext } from './useAdminData'

const { Text } = Typography

function relativeTime(iso: string, now = Date.now()): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  const s = Math.max(0, Math.round((now - t) / 1000))
  if (s < 60) return 'just now'
  const units: Array<[number, string]> = [
    [86400, 'd'],
    [3600, 'h'],
    [60, 'm'],
  ]
  for (const [size, label] of units) {
    if (s >= size) return `${Math.floor(s / size)}${label} ago`
  }
  return ''
}

const count = (n: number | null | undefined) => (n == null ? '—' : formatCount(n))

export default function AdminDatasets() {
  const { datasets, collections, status } = useAdminContext()
  const [query, setQuery] = useState('')

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return datasets
    return datasets.filter((d) => {
      const coll = collectionName(d.collection_id, collections) ?? ''
      return [d.name, d.slug, coll].some((s) => s.toLowerCase().includes(q))
    })
  }, [datasets, collections, query])

  const columns: ColumnsType<AdminDataset> = [
    {
      title: 'Name',
      key: 'name',
      defaultSortOrder: 'ascend',
      sorter: (a, b) => a.name.localeCompare(b.name),
      render: (_, d) => (
        <Space orientation="vertical" size={0}>
          <Link to={`/admin/datasets/${d.slug}`}>{d.name}</Link>
          <Text type="secondary">{d.slug}</Text>
        </Space>
      ),
    },
    {
      title: 'Collection',
      key: 'collection',
      responsive: ['md'],
      render: (_, d) => collectionName(d.collection_id, collections) ?? '—',
    },
    {
      title: 'Access',
      key: 'access',
      render: (_, d) =>
        d.is_public ? (
          'public'
        ) : (
          <Space size={4} wrap>
            <span>private</span>
            {d.required_roles.map((r) => (
              <Tag key={r}>{r}</Tag>
            ))}
          </Space>
        ),
    },
    {
      title: 'Cells',
      key: 'cells',
      responsive: ['md'],
      align: 'right',
      sorter: (a, b) => (a.metadata?.n_obs ?? -1) - (b.metadata?.n_obs ?? -1),
      render: (_, d) => count(d.metadata?.n_obs),
    },
    {
      title: 'Genes',
      key: 'genes',
      responsive: ['md'],
      align: 'right',
      sorter: (a, b) => (a.metadata?.n_vars ?? -1) - (b.metadata?.n_vars ?? -1),
      render: (_, d) => count(d.metadata?.n_vars),
    },
    {
      title: 'Features',
      key: 'features',
      responsive: ['md'],
      render: (_, d) => (
        <Space size={4} wrap>
          {d.chat_enabled && <Tag>Chat</Tag>}
          {d.anonymous_chat && <Tag>Anon chat</Tag>}
          {d.mcp_enabled && <Tag>MCP</Tag>}
        </Space>
      ),
    },
    {
      title: 'Harvest',
      key: 'harvest',
      render: (_, d) => {
        const h = harvestState(d.metadata)
        if (h.kind === 'unknown') return <Text type="secondary">never</Text>
        return (
          <Space orientation="vertical" size={0}>
            {h.kind === 'ok' ? (
              <span>ok</span>
            ) : (
              <Tooltip title={h.error}>
                <Text type="danger">error</Text>
              </Tooltip>
            )}
            <Text type="secondary">{relativeTime(h.at)}</Text>
          </Space>
        )
      },
    },
    {
      title: 'Strata',
      key: 'strata',
      render: (_, d) => strataState(d.metadata),
    },
  ]

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <Input.Search
        placeholder="Search name, slug or collection"
        allowClear
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ maxWidth: 360 }}
      />
      <Table<AdminDataset>
        rowKey="id"
        size="small"
        loading={status === 'loading'}
        columns={columns}
        dataSource={rows}
        pagination={{ pageSize: 50, hideOnSinglePage: true }}
      />
    </Space>
  )
}
