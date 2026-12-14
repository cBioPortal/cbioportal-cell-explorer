import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Checkbox, Input, Segmented, Space, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { relativeTime, userDisplayName } from './adminFormat'
import RoleTags, { RoleLegend } from './RoleTags'
import { listUsers } from './usersApi'

const { Text } = Typography

type UserRow = Awaited<ReturnType<typeof listUsers>>['users'][number]

type KindFilter = 'all' | 'person' | 'service'

const PAGE_SIZE = 50

const columns: ColumnsType<UserRow> = [
  {
    title: 'Name',
    key: 'name',
    render: (_, u) => (
      <Space size={6}>
        <Link to={`/admin/users/${u.id}`}>{userDisplayName(u)}</Link>
        {u.kind === 'service' && <Tag>Service account</Tag>}
      </Space>
    ),
  },
  { title: 'Email', dataIndex: 'email', key: 'email', render: (e: string | null) => e ?? '—' },
  {
    title: 'Roles',
    key: 'roles',
    render: (_, u) => <RoleTags providerRoles={u.provider_roles} appRoles={u.app_roles} />,
  },
  {
    title: 'Last seen',
    dataIndex: 'last_seen_at',
    key: 'last_seen_at',
    render: (t: string) => relativeTime(t),
  },
  {
    title: 'Status',
    key: 'status',
    render: (_, u) => (u.disabled_at ? <Tag color="red">Disabled</Tag> : <Text type="secondary">Active</Text>),
  },
]

export default function AdminUsers() {
  const [q, setQ] = useState('')
  const [disabledOnly, setDisabledOnly] = useState(false)
  const [adminOnly, setAdminOnly] = useState(false)
  const [kind, setKind] = useState<KindFilter>('all')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<UserRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    const timer = setTimeout(() => {
      listUsers({
        q: q.trim() || undefined,
        disabled: disabledOnly ? true : undefined,
        role: adminOnly ? 'admin' : undefined,
        kind: kind === 'all' ? undefined : kind,
        offset: (page - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      })
        .then((r) => {
          if (cancelled) return
          setRows(r.users)
          setTotal(r.total)
          setError(null)
        })
        .catch((e: Error) => !cancelled && setError(e.message))
        .finally(() => !cancelled && setLoading(false))
    }, q ? 250 : 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [q, disabledOnly, adminOnly, kind, page])

  return (
    <div>
      <Typography.Title level={4}>Users</Typography.Title>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <Space wrap>
          <Input.Search
            allowClear
            placeholder="Search name, email or subject"
            style={{ width: 280 }}
            onChange={(e) => { setQ(e.target.value); setPage(1) }}
          />
          <Segmented
            aria-label="Kind"
            value={kind}
            onChange={(v) => { setKind(v as KindFilter); setPage(1) }}
            options={[
              { label: 'All', value: 'all' },
              { label: 'People', value: 'person' },
              { label: 'Service accounts', value: 'service' },
            ]}
          />
          <Checkbox checked={disabledOnly} onChange={(e) => { setDisabledOnly(e.target.checked); setPage(1) }}>
            Disabled only
          </Checkbox>
          <Checkbox checked={adminOnly} onChange={(e) => { setAdminOnly(e.target.checked); setPage(1) }}>
            Admins only
          </Checkbox>
        </Space>
        <RoleLegend />
      </div>
      {error && <Alert type="error" message={error} style={{ marginBottom: 16 }} />}
      <Table
        rowKey="id"
        size="small"
        columns={columns}
        dataSource={rows}
        loading={loading}
        pagination={{ current: page, pageSize: PAGE_SIZE, total, showSizeChanger: false, onChange: setPage }}
      />
    </div>
  )
}
