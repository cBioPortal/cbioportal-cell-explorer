import { Outlet } from 'react-router-dom'
import AppShell from '../../components/AppShell'
import useAppStore, { selectIsAdmin } from '../../store/useAppStore'
import AdminGate from './AdminGate'
import { ADMIN_NAV } from './adminNav'
import { AdminDataContext, useAdminData } from './useAdminData'

export default function AdminLayout() {
  const authChecked = useAppStore((s) => s.authChecked)
  const isAdmin = useAppStore(selectIsAdmin)
  // Cosmetic only; the API enforces access. Never fetch for non-admins.
  const data = useAdminData(authChecked && isAdmin)

  return (
    <AppShell label="Admin" items={ADMIN_NAV}>
      <AdminDataContext.Provider value={data}>
        <AdminGate>
          <Outlet />
        </AdminGate>
      </AdminDataContext.Provider>
    </AppShell>
  )
}
