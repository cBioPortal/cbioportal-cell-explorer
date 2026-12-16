import { BookOutlined, CloudServerOutlined, DatabaseOutlined, FieldStringOutlined, FileTextOutlined, FolderOutlined, ApartmentOutlined, SafetyCertificateOutlined, TeamOutlined } from '@ant-design/icons'
import type { AppShellItem } from '../../components/AppShell'

export const ADMIN_NAV: AppShellItem[] = [
  { key: 'datasets', label: 'Datasets', icon: <DatabaseOutlined />, to: '/admin', group: 'Catalogue' },
  { key: 'collections', label: 'Collections', icon: <FolderOutlined />, to: '/admin/collections', group: 'Catalogue' },
  { key: 'fields', label: 'Fields', icon: <FieldStringOutlined />, to: '/admin/fields', group: 'Catalogue' },
  { key: 'ontology-mapping', label: 'Ontology mapping', icon: <ApartmentOutlined />, to: '/admin/ontology-mapping', group: 'Catalogue' },
  { key: 'users', label: 'Users', icon: <TeamOutlined />, to: '/admin/users', group: 'Access' },
  { key: 'roles', label: 'Roles', icon: <SafetyCertificateOutlined />, to: '/admin/roles', group: 'Access' },
  { key: 'reference-data', label: 'Reference data', icon: <BookOutlined />, to: '/admin/reference-data', group: 'System' },
  { key: 'datasources', label: 'Datasources', icon: <CloudServerOutlined />, to: '/admin/datasources', group: 'System' },
  { key: 'logs', label: 'Logs', icon: <FileTextOutlined />, to: '/admin/logs', group: 'System' },
]
