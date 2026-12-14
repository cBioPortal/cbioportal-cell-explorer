import { AppstoreOutlined, IdcardOutlined } from '@ant-design/icons'
import { Space, Tag, Tooltip, Typography } from 'antd'

const { Text } = Typography

// Where a role comes from: the identity provider's token, or a grant made in Cell Explorer.
export const ProviderMark = () => <IdcardOutlined data-source="provider" />
export const AppMark = () => <AppstoreOutlined data-source="app" />

export function describe(provider: boolean, app: boolean): string {
  if (provider && app) return 'provider role and app role'
  return provider ? 'provider role' : 'app role'
}

export const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1)

/** One pill per role, marked with its source(s); roles with an app grant are blue. */
export default function RoleTags({ providerRoles, appRoles }: { providerRoles: string[]; appRoles: string[] }) {
  const roles = [...new Set([...providerRoles, ...appRoles])].sort()
  return (
    <Space size={[0, 4]} wrap role="list">
      {roles.map((r) => {
        const provider = providerRoles.includes(r)
        const app = appRoles.includes(r)
        const label = describe(provider, app)
        return (
          <Tooltip key={r} title={capitalize(label)}>
            <Tag role="listitem" aria-label={`${r}: ${label}`} color={app ? 'blue' : undefined}>
              <Space size={4}>
                {provider && <ProviderMark />}
                {app && <AppMark />}
                {r}
              </Space>
            </Tag>
          </Tooltip>
        )
      })}
    </Space>
  )
}

export function RoleLegend() {
  return (
    <Space size={16}>
      <Text type="secondary"><ProviderMark /> <span>Provider role</span></Text>
      <Text type="secondary"><AppMark /> <span>App role</span></Text>
    </Space>
  )
}
