import { CloudServerOutlined, DatabaseOutlined, SettingOutlined, TagsOutlined } from '@ant-design/icons'
import type { AppShellItem } from '../../components/AppShell'

export const ADMIN_NAV: AppShellItem[] = [
  { key: 'datasets', label: 'Datasets', icon: <DatabaseOutlined />, to: '/admin' },
  { key: 'datasources', label: 'Datasources', icon: <CloudServerOutlined />, to: '/admin/datasources' },
  { key: 'tags', label: 'Tags', icon: <TagsOutlined />, to: '/admin/tags' },
  { key: 'settings', label: 'Settings', icon: <SettingOutlined />, to: '/admin/settings' },
]
