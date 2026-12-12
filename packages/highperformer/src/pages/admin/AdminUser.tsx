import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Alert, Button, Modal, Select, Space, Table, Tabs, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import useAppStore from '../../store/useAppStore'
import BackLink from './BackLink'
import RoleTags from './RoleTags'
import CollectionGroupedTable, { type GroupedRow, type ItemGroup } from './CollectionGroupedTable'
import { collectionName, formatServerTime, relativeTime, userDisplayName } from './adminFormat'
import { displayName, groupDatasets } from './datasetGroups'
import type { AdminDataset } from './types'
import { useAdminContext } from './useAdminData'
import { getUser, getUserAccess, grantableRoles, revokeUserMcp, setUserDisabled, setUserRoles } from './usersApi'

const { Text, Title } = Typography

type UserDetail = Awaited<ReturnType<typeof getUser>>
type Report = Awaited<ReturnType<typeof getUserAccess>>
type DatasetAccess = Report['datasets'][number]
type AccessItem = { dataset: AdminDataset; access: DatasetAccess }
type AccessGroup = ItemGroup<AccessItem>

const TAB_KEYS = ['roles', 'access', 'mcp', 'history']

const message = (e: unknown) => (e instanceof Error ? e.message : 'Request failed')

function RolesTab({ user, onSaved }: { user: UserDetail; onSaved: () => Promise<void> }) {
  const [grantable, setGrantable] = useState<string[]>([])
  const [selected, setSelected] = useState<string[]>(user.app_roles)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    grantableRoles().then(setGrantable, () => {})
  }, [])
  useEffect(() => setSelected(user.app_roles), [user.app_roles])

  const options = [...new Set([...grantable, ...user.app_roles])].map((r) => ({ value: r, label: r }))
  const unchanged =
    selected.length === user.app_roles.length && selected.every((r) => user.app_roles.includes(r))

  const save = async () => {
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      await setUserRoles(user.id, selected)
      await onSaved()
      setSaved(true)
    } catch (e) {
      setError(message(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ maxWidth: 560 }}>
      <Title level={5}>Provider roles</Title>
      <div data-testid="provider-roles">
        {user.provider_roles.length ? <RoleTags providerRoles={user.provider_roles} appRoles={[]} /> : <Text type="secondary">None</Text>}
      </div>
      <Text type="secondary">
        from the identity provider
        {user.provider_roles_seen_at ? `, as of ${relativeTime(user.provider_roles_seen_at)}` : ''}
      </Text>
      <Title level={5} style={{ marginTop: 24 }}>App roles</Title>
      <Select
        mode="multiple"
        aria-label="App roles"
        style={{ width: '100%' }}
        value={selected}
        options={options}
        onChange={(v) => {
          setSelected(v)
          setSaved(false)
        }}
        placeholder="No app roles"
      />
      <Space style={{ marginTop: 12 }}>
        <Button type="primary" loading={saving} disabled={unchanged} onClick={save}>
          Save
        </Button>
        {saved && <Text type="success">Saved. This takes effect within about 10 seconds.</Text>}
      </Space>
      {error && <Alert type="error" showIcon title={error} style={{ marginTop: 12 }} />}
    </div>
  )
}

function AccessTab({ report }: { report: Report }) {
  const { datasets, collections } = useAdminContext()
  const chatEnabled = useAppStore((s) => s.backendInfo?.chat_enabled)

  const groups = useMemo<AccessGroup[]>(() => {
    const bySlug = new Map(report.datasets.map((a) => [a.slug, a]))
    const known = new Map(datasets.map((d) => [d.slug, d]))
    const rows = report.datasets.map(
      (a) => known.get(a.slug) ?? ({ id: a.slug, slug: a.slug, name: a.name, collection_id: null } as AdminDataset),
    )
    return groupDatasets(rows, collections, { query: '', problem: null }, []).map((g) => ({
      id: g.id,
      name: g.name,
      items: g.datasets.map((dataset) => ({ dataset, access: bySlug.get(dataset.slug)! })),
    }))
  }, [report, datasets, collections])

  const columns: ColumnsType<GroupedRow<AccessItem, AccessGroup>> = [
    {
      title: 'Dataset',
      key: 'name',
      onCell: (r) => (r.kind === 'heading' ? { colSpan: 3 } : {}),
      render: (_, r) =>
        r.kind === 'item' ? (
          <Link to={`/admin/datasets/${r.item.dataset.slug}`}>{displayName(r.item.access.name, r.group.name)}</Link>
        ) : null,
    },
    {
      title: 'Access',
      key: 'allowed',
      onCell: (r) => (r.kind === 'heading' ? { colSpan: 0 } : {}),
      render: (_, r) =>
        r.kind === 'item' ? (
          r.item.access.allowed ? <Tag color="green">Allowed</Tag> : <Tag color="red">Denied</Tag>
        ) : null,
    },
    {
      title: 'Reason',
      key: 'reason',
      onCell: (r) => (r.kind === 'heading' ? { colSpan: 0 } : {}),
      render: (_, r) => (r.kind === 'item' ? r.item.access.reason : null),
    },
  ]

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Text strong>Chat</Text>{' '}
        {chatEnabled === false ? (
          <Text type="secondary">Chat isn't enabled on this site</Text>
        ) : (
          <>
            {report.chat.allowed ? <Tag color="green">Allowed</Tag> : <Tag color="red">Denied</Tag>}
            {report.chat.reason && <Text type="secondary">{report.chat.reason}</Text>}
          </>
        )}
      </div>
      <CollectionGroupedTable
        groups={groups}
        columns={columns}
        heading={(g) => (
          <Text strong data-testid="collection-heading">
            {`${g.name ?? 'No collection'} · ${g.items.length} ${g.items.length === 1 ? 'dataset' : 'datasets'}`}
          </Text>
        )}
        emptyText="No datasets"
      />
    </div>
  )
}

function McpTab({ user, onChanged, onError }: { user: UserDetail; onChanged: () => void; onError: (m: string) => void }) {
  const columns: ColumnsType<UserDetail['mcp_grants'][number]> = [
    { title: 'Client', dataIndex: 'client_id', key: 'client' },
    { title: 'Granted', dataIndex: 'created_at', key: 'created', render: (t: string) => relativeTime(t) },
    { title: 'Expires', dataIndex: 'expires_at', key: 'expires', render: (t: string) => formatServerTime(t) },
  ]
  const confirm = () =>
    Modal.confirm({
      title: 'Revoke MCP access?',
      content: 'All of this person\'s MCP connections will stop working.',
      okText: 'Revoke',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await revokeUserMcp(user.id)
        } catch (e) {
          onError(message(e))
        }
        onChanged()
      },
    })
  return (
    <div>
      <Table rowKey="id" size="small" pagination={false} columns={columns} dataSource={user.mcp_grants} locale={{ emptyText: 'No active MCP grants' }} />
      <Button danger style={{ marginTop: 12 }} disabled={user.mcp_grants.length === 0} onClick={confirm}>
        Revoke MCP access
      </Button>
    </div>
  )
}

function HistoryTab({ user }: { user: UserDetail }) {
  type Entry = UserDetail['audit'][number]
  const detail = (e: Entry) => {
    const d = e.detail ?? {}
    if (typeof d.role === 'string') return d.role
    if (d.revoked != null) return String(d.revoked)
    return ''
  }
  const columns: ColumnsType<Entry> = [
    { title: 'When', dataIndex: 'at', key: 'at', render: (t: string) => formatServerTime(t) },
    { title: 'Who', key: 'who', render: (_, e) => e.actor_label ?? '—' },
    { title: 'Action', dataIndex: 'action', key: 'action' },
    { title: 'Role / count', key: 'detail', render: (_, e) => detail(e) },
  ]
  return <Table rowKey="id" size="small" pagination={false} columns={columns} dataSource={user.audit} locale={{ emptyText: 'No history yet' }} />
}

export default function AdminUser() {
  const { id } = useParams<{ id: string }>()
  const [params, setParams] = useSearchParams()
  // Results for a user other than the one on screen are dropped.
  const idRef = useRef(id)
  idRef.current = id
  const [user, setUser] = useState<UserDetail | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [accessError, setAccessError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [toggled, setToggled] = useState<'Disabled' | 'Enabled' | null>(null)

  const refresh = useCallback(async () => {
    if (!id) return
    const [u, r] = await Promise.allSettled([getUser(id), getUserAccess(id)])
    if (idRef.current !== id) return
    if (u.status === 'fulfilled') {
      setUser(u.value)
      setLoadError(null)
    } else setLoadError(message(u.reason))
    if (r.status === 'fulfilled') {
      setReport(r.value)
      setAccessError(null)
    } else setAccessError(message(r.reason))
  }, [id])

  useEffect(() => {
    setUser(null)
    setReport(null)
    setAccessError(null)
    setLoadError(null)
    setActionError(null)
    setToggled(null)
    void refresh()
  }, [refresh])

  if (loadError && !user) {
    return (
      <div>
        <BackLink to="/admin/users" label="Users" />
        <Alert type="error" showIcon title={loadError} style={{ marginTop: 12 }} />
      </div>
    )
  }
  if (!user || user.id !== id) return <div><BackLink to="/admin/users" label="Users" /></div>

  const disabled = user.disabled_at != null
  const toggle = () => {
    const run = async () => {
      setToggled(null)
      try {
        const updated = await setUserDisabled(user.id, !disabled)
        if (idRef.current !== user.id) return
        setUser(updated)
        setActionError(null)
        setToggled(disabled ? 'Enabled' : 'Disabled')
        getUserAccess(user.id).then(
          (r) => {
            if (idRef.current !== user.id) return
            setReport(r)
            setAccessError(null)
          },
          (e) => {
            if (idRef.current === user.id) setAccessError(message(e))
          },
        )
      } catch (e) {
        if (idRef.current === user.id) setActionError(message(e))
      }
    }
    if (!disabled) {
      Modal.confirm({
        title: `Disable ${userDisplayName(user)}?`,
        content: 'They will be signed out and lose access to everything, and their MCP access will be revoked.',
        okText: 'Disable',
        okButtonProps: { danger: true },
        onOk: run,
      })
    } else void run()
  }

  const requested = params.get('tab') ?? 'roles'
  const active = TAB_KEYS.includes(requested) ? requested : 'roles'

  const items = [
    {
      key: 'roles',
      label: 'Roles',
      children: <RolesTab user={user} onSaved={refresh} />,
    },
    {
      key: 'access',
      label: 'Access',
      children: accessError ? (
        <Alert type="error" showIcon title={accessError} />
      ) : report ? (
        <AccessTab report={report} />
      ) : (
        <Text type="secondary">Loading access…</Text>
      ),
    },
    { key: 'mcp', label: 'MCP', children: <McpTab user={user} onChanged={() => void refresh()} onError={(m) => { if (idRef.current === user.id) setActionError(m) }} /> },
    { key: 'history', label: 'History', children: <HistoryTab user={user} /> },
  ]

  return (
    <div>
      <div style={{ marginBottom: 8 }}>
        <BackLink to="/admin/users" label="Users" />
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
          <Space size={8} align="baseline" wrap>
            <Title level={4} style={{ margin: 0 }}>{userDisplayName(user)}</Title>
            {user.kind === 'service' && <Tag>Service account</Tag>}
            {disabled ? <Tag color="red">Disabled</Tag> : <Tag color="green">Active</Tag>}
          </Space>
          <Button danger={!disabled} onClick={toggle}>{disabled ? 'Enable' : 'Disable'}</Button>
        </div>
        {user.email && <div><Text type="secondary">{user.email}</Text></div>}
        {user.provider_sub && (
          <Text type="secondary" data-testid="provider-line">
            Provider <Text code copyable>{user.issuer}</Text> · Subject <Text code copyable>{user.provider_sub}</Text>
          </Text>
        )}
        {toggled && (
          <div>
            <Text type="success">{toggled}. This takes effect within about 10 seconds.</Text>
          </div>
        )}
        {actionError && <Alert type="error" showIcon title={actionError} closable onClose={() => setActionError(null)} style={{ marginTop: 8 }} />}
      </div>
      <Tabs activeKey={active} onChange={(key) => setParams({ tab: key }, { replace: true })} items={items} />
    </div>
  )
}
