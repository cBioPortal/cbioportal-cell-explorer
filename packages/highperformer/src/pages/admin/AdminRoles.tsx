import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Form, Input, Popconfirm, Space, Table, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { AppMark, ProviderMark, capitalize, describe } from './RoleTags'
import { roleHref } from './AdminRole'
import { relativeTime } from './adminFormat'
import { createRole, deleteRole, listRoles, updateRole, type RoleSummary } from './rolesApi'

const { Text } = Typography

export default function AdminRoles() {
  const [rows, setRows] = useState<RoleSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    listRoles()
      .then((r) => !cancelled && setRows(r))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const replace = (r: RoleSummary) => {
    setRows((prev) => prev.map((x) => (x.name === r.name ? r : x)))
    setError(null)
  }

  const onCreate = async (v: { name: string; description?: string }) => {
    setSaving(true)
    setCreateError(null)
    try {
      const r = await createRole(v.name.trim(), v.description?.trim() || undefined)
      setRows((prev) => [...prev, r].sort((a, b) => a.name.localeCompare(b.name)))
      setError(null)
      setCreating(false)
    } catch (e) {
      setCreateError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const onDelete = async (name: string) => {
    try {
      await deleteRole(name)
      setRows((prev) => prev.filter((x) => x.name !== name))
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const columns: ColumnsType<RoleSummary> = [
    {
      title: 'Role',
      dataIndex: 'name',
      key: 'name',
      render: (n: string, r) => (
        <Space size={8} wrap>
          <Link to={roleHref(n)}>{n}</Link>
          {r.user_count === 0 && <Text type="secondary">nobody holds this yet</Text>}
        </Space>
      ),
    },
    {
      title: 'Source',
      dataIndex: 'sources',
      key: 'sources',
      render: (sources: RoleSummary['sources']) => {
        const provider = sources.includes('provider')
        const app = sources.includes('app')
        return (
          <Space size={4}>
            {provider && <ProviderMark />}
            {app && <AppMark />}
            {capitalize(describe(provider, app))}
          </Space>
        )
      },
    },
    {
      title: 'Last sent by provider',
      dataIndex: 'provider_last_seen_at',
      key: 'provider_last_seen_at',
      render: (t: string | null) => (t ? relativeTime(t) : '—'),
    },
    { title: 'Users', dataIndex: 'user_count', key: 'user_count', align: 'right' },
    {
      title: 'Datasets',
      dataIndex: 'datasets',
      key: 'datasets',
      render: (ds: string[]) =>
        ds.length ? (
          <Space size={8} wrap>
            {ds.map((s) => <Link key={s} to={`/admin/datasets/${s}`}>{s}</Link>)}
          </Space>
        ) : '—',
    },
    {
      title: 'Description',
      dataIndex: 'description',
      key: 'description',
      render: (d: string | null, r) => (
        <Text
          editable={{
            text: d ?? '',
            onChange: (v) => {
              if (v === (d ?? '')) return
              updateRole(r.name, v).then(replace).catch((e: Error) => setError(e.message))
            },
          }}
        >
          {d ?? ''}
        </Text>
      ),
    },
    {
      title: '',
      key: 'actions',
      render: (_, r) =>
        r.delete_blocked_reason ? (
          <Tooltip title={r.delete_blocked_reason}>
            <span><Button size="small" danger disabled>Delete</Button></span>
          </Tooltip>
        ) : (
          <Popconfirm
            title={`Delete role ${r.name}?`}
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={() => onDelete(r.name)}
          >
            <Button size="small" danger>Delete</Button>
          </Popconfirm>
        ),
    },
  ]

  return (
    <div>
      <Typography.Title level={4}>Roles</Typography.Title>
      <div style={{ marginBottom: 16 }}>
        <Button type="primary" onClick={() => { setCreating(true); setCreateError(null) }}>New role</Button>
      </div>
      {creating && (
        <Form layout="vertical" onFinish={onCreate} style={{ maxWidth: 480, marginBottom: 16 }}>
          {createError && <Alert type="error" message={createError} showIcon style={{ marginBottom: 12 }} />}
          <Form.Item label="Name" name="name" rules={[{ required: true, message: 'Name is required' }]}>
            <Input />
          </Form.Item>
          <Form.Item label="Description" name="description">
            <Input />
          </Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" loading={saving}>Create</Button>
            <Button onClick={() => setCreating(false)}>Cancel</Button>
          </Space>
        </Form>
      )}
      {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />}
      <Table<RoleSummary>
        size="small"
        rowKey="name"
        columns={columns}
        dataSource={rows}
        loading={loading}
        pagination={false}
      />
    </div>
  )
}
