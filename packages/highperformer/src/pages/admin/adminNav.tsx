import { CloudServerOutlined, DatabaseOutlined, FileTextOutlined, SafetyCertificateOutlined, SettingOutlined, TagsOutlined, TeamOutlined } from '@ant-design/icons'
import type { AppShellItem } from '../../components/AppShell'

export const ADMIN_NAV: AppShellItem[] = [
  { key: 'datasets', label: 'Datasets', icon: <DatabaseOutlined />, to: '/admin' },
  { key: 'datasources', label: 'Datasources', icon: <CloudServerOutlined />, to: '/admin/datasources' },
  { key: 'tags', label: 'Tags', icon: <TagsOutlined />, to: '/admin/tags' },
  { key: 'users', label: 'Users', icon: <TeamOutlined />, to: '/admin/users' },
  { key: 'roles', label: 'Roles', icon: <SafetyCertificateOutlined />, to: '/admin/roles' },
  { key: 'logs', label: 'Logs', icon: <FileTextOutlined />, to: '/admin/logs' },
  { key: 'settings', label: 'Settings', icon: <SettingOutlined />, to: '/admin/settings' },
]
