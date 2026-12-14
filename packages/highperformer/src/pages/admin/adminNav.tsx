import { CloudServerOutlined, DatabaseOutlined, FieldStringOutlined, FileTextOutlined, SafetyCertificateOutlined, TeamOutlined } from '@ant-design/icons'
import type { AppShellItem } from '../../components/AppShell'

export const ADMIN_NAV: AppShellItem[] = [
  { key: 'datasets', label: 'Datasets', icon: <DatabaseOutlined />, to: '/admin' },
  { key: 'datasources', label: 'Datasources', icon: <CloudServerOutlined />, to: '/admin/datasources' },
  { key: 'fields', label: 'Fields', icon: <FieldStringOutlined />, to: '/admin/fields' },
  { key: 'users', label: 'Users', icon: <TeamOutlined />, to: '/admin/users' },
  { key: 'roles', label: 'Roles', icon: <SafetyCertificateOutlined />, to: '/admin/roles' },
  { key: 'logs', label: 'Logs', icon: <FileTextOutlined />, to: '/admin/logs' },
]
