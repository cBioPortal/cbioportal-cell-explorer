import { DatabaseOutlined, SettingOutlined, TagsOutlined } from '@ant-design/icons'
import { Outlet } from 'react-router-dom'
import AppShell, { type AppShellItem } from '../../components/AppShell'
import useAppStore, { selectIsAdmin } from '../../store/useAppStore'
import AdminGate from './AdminGate'
import { AdminDataContext, useAdminData } from './useAdminData'

const NAV: AppShellItem[] = [
  { key: 'datasets', label: 'Datasets', icon: <DatabaseOutlined />, to: '/admin' },
  { key: 'tags', label: 'Tags', icon: <TagsOutlined />, to: '/admin/tags' },
  { key: 'settings', label: 'Settings', icon: <SettingOutlined />, to: '/admin/settings' },
]

export default function AdminLayout() {
  const authChecked = useAppStore((s) => s.authChecked)
  const isAdmin = useAppStore(selectIsAdmin)
  // Cosmetic only; the API enforces access. Never fetch for non-admins.
  const data = useAdminData(authChecked && isAdmin)

  return (
    <AppShell label="Admin" items={NAV}>
      <AdminDataContext.Provider value={data}>
        <AdminGate>
          <Outlet />
        </AdminGate>
      </AdminDataContext.Provider>
    </AppShell>
  )
}
