import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert, Button, Card, Popconfirm, Select, Space, Table, Typography, message } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import BackLink from './BackLink'
import { AppMark, ProviderMark, capitalize, describe } from './RoleTags'
import { listRoles, type RoleSummary } from './rolesApi'
import { updateDataset } from './saveDataset'
import type { AdminDataset } from './types'
import { useAdminContext } from './useAdminData'
import { listUsers, setUserRoles } from './usersApi'

const { Paragraph, Text, Title } = Typography
const SAVED = 'Saved · live for visitors on next page load'

type Member = Awaited<ReturnType<typeof listUsers>>['users'][number]

/** Link to a role's page; the name is encoded whole, so `/teamlabs` stays one path segment. */
export const roleHref = (name: string) => `/admin/roles/${encodeURIComponent(name)}`

function DatasetsCard({ name }: { name: string }) {
  const { datasets, replaceDataset } = useAdminContext()
  const opens = datasets.filter((d) => d.required_roles.includes(name))
  const addable = datasets.filter((d) => !d.is_public && !d.required_roles.includes(name))

  const setRoles = async (d: AdminDataset, roles: string[]) => {
    try {
      replaceDataset(await updateDataset(d.slug, { required_roles: roles }))
      message.success(SAVED)
    } catch (e) {
      message.error((e as Error).message)
    }
  }

  return (
    <Card size="small" title="Datasets it opens">
      {opens.length === 0 ? (
        <Paragraph type="secondary">No dataset requires this role.</Paragraph>
      ) : (
        <Space orientation="vertical" size={4} style={{ width: '100%', marginBottom: 12 }}>
          {opens.map((d) => (
            <Space key={d.id} style={{ justifyContent: 'space-between', width: '100%' }}>
              <Link to={`/admin/datasets/${d.slug}?tab=overview`}>{d.name}</Link>
              <Popconfirm
                title="Remove access?"
                description="Its holders lose access unless another role allows them."
                okText="Remove"
                okButtonProps={{ danger: true }}
                onConfirm={() => setRoles(d, d.required_roles.filter((r) => r !== name))}
              >
                <Button size="small">Remove</Button>
              </Popconfirm>
            </Space>
          ))}
        </Space>
      )}
      <Select
        aria-label="Add to a private dataset"
        placeholder="Add to a private dataset"
        showSearch
        optionFilterProp="label"
        value={null}
        style={{ width: '100%', maxWidth: 420 }}
        options={addable.map((d) => ({ value: d.slug, label: d.name }))}
        onChange={(slug: string) => {
          const d = addable.find((x) => x.slug === slug)
          if (d) void setRoles(d, [...d.required_roles, name])
        }}
      />
      <Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0 }}>
        Public datasets are open to everyone.
      </Paragraph>
    </Card>
  )
}

function MembersCard({ role }: { role: RoleSummary }) {
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [found, setFound] = useState<Member[]>([])
  const appRole = role.sources.includes('app')

  const load = useCallback(() => {
    setLoading(true)
    return listUsers({ role: role.name, limit: 200 })
      .then((r) => setMembers(r.users))
      .catch((e: Error) => message.error(e.message))
      .finally(() => setLoading(false))
  }, [role.name])

  useEffect(() => {
    void load()
  }, [load])

  const setAppRoles = async (u: Member, roles: string[]) => {
    try {
      await setUserRoles(u.id, roles)
      message.success('Saved')
      await load()
    } catch (e) {
      message.error((e as Error).message)
    }
  }

  const columns: ColumnsType<Member> = [
    {
      title: 'User',
      key: 'user',
      render: (_, u) => (
        <Space orientation="vertical" size={0}>
          <Link to={`/admin/users/${u.id}`}>{u.name ?? u.email ?? u.provider_sub ?? u.id}</Link>
          {u.email && u.name && <Text type="secondary" style={{ fontSize: 12 }}>{u.email}</Text>}
        </Space>
      ),
    },
    {
      title: 'Holds it as',
      key: 'source',
      render: (_, u) => describe(u.provider_roles.includes(role.name), u.app_roles.includes(role.name)),
    },
    {
      title: '',
      key: 'actions',
      render: (_, u) =>
        u.app_roles.includes(role.name) ? (
          <Popconfirm
            title={`Remove ${role.name} from this user?`}
            okText="Remove"
            okButtonProps={{ danger: true }}
            onConfirm={() => setAppRoles(u, u.app_roles.filter((r) => r !== role.name))}
          >
            <Button size="small">Remove</Button>
          </Popconfirm>
        ) : (
          <Text type="secondary">as sent by the provider</Text>
        ),
    },
  ]

  return (
    <Card size="small" title="Members">
      {appRole && (
        <Select
          aria-label="Add member"
          placeholder="Add member (search name or email)"
          showSearch
          filterOption={false}
          value={null}
          style={{ width: '100%', maxWidth: 420, marginBottom: 12 }}
          onSearch={(q) => {
            if (!q.trim()) return setFound([])
            listUsers({ q: q.trim(), limit: 20 }).then((r) => setFound(r.users), () => setFound([]))
          }}
          options={found
            .filter((u) => !u.app_roles.includes(role.name))
            .map((u) => ({ value: u.id, label: u.name ?? u.email ?? u.id }))}
          onChange={(id: string) => {
            const u = found.find((x) => x.id === id)
            if (u) void setAppRoles(u, [...u.app_roles, role.name])
          }}
        />
      )}
      {!appRole && <Paragraph type="secondary">Members come from the identity provider.</Paragraph>}
      {!loading && members.length === 0 ? (
        <Paragraph type="secondary">Nobody holds this yet.</Paragraph>
      ) : (
        <Table<Member> rowKey="id" size="small" pagination={false} columns={columns} dataSource={members} loading={loading} />
      )}
    </Card>
  )
}

/** One role: the datasets it opens (editable) and who holds it (app grants editable, provider grants read-only). */
export default function AdminRole() {
  const name = useParams().name ?? ''
  const [role, setRole] = useState<RoleSummary | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    listRoles().then(
      (rs) => live && setRole(rs.find((r) => r.name === name) ?? null),
      (e: Error) => live && setError(e.message),
    )
    return () => {
      live = false
    }
  }, [name])

  const provider = !!role?.sources.includes('provider')
  const app = !!role?.sources.includes('app')

  return (
    <div>
      <BackLink to="/admin/roles" label="Roles" />
      <Title level={4} style={{ marginTop: 8 }}>
        <Text code style={{ fontSize: 'inherit' }}>{name}</Text>
      </Title>
      {error && <Alert type="error" showIcon title={error} />}
      {role === null && <Alert type="warning" showIcon title={`No role named ${name}`} />}
      {role && (
        <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
          <Space size={4}>
            {provider && <ProviderMark />}
            {app && <AppMark />}
            <Text>{capitalize(describe(provider, app))}</Text>
            {role.description && <Text type="secondary">· {role.description}</Text>}
          </Space>
          <DatasetsCard name={name} />
          <MembersCard role={role} />
        </Space>
      )}
    </div>
  )
}
