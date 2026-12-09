import { Layout } from 'antd'
import { NavLink, Outlet } from 'react-router-dom'
import useAppStore, { selectIsAdmin } from '../../store/useAppStore'
import AdminGate from './AdminGate'
import { AdminDataContext, useAdminData } from './useAdminData'

const { Header, Content } = Layout

const linkStyle = { marginRight: 20 }

export default function AdminLayout() {
  const authChecked = useAppStore((s) => s.authChecked)
  const isAdmin = useAppStore(selectIsAdmin)
  // Cosmetic only; the API enforces access. Never fetch for non-admins.
  const data = useAdminData(authChecked && isAdmin)

  return (
    <Layout style={{ minHeight: '100vh', background: '#fff' }}>
      <Header style={{ background: '#fff', borderBottom: '1px solid #eee', padding: '0 24px' }}>
        <strong style={{ marginRight: 32 }}>Admin</strong>
        <NavLink to="/admin" end style={linkStyle}>Datasets</NavLink>
        <NavLink to="/admin/tags" style={linkStyle}>Tags</NavLink>
      </Header>
      <Content style={{ padding: 24 }}>
        <AdminDataContext.Provider value={data}>
          <AdminGate>
            <Outlet />
          </AdminGate>
        </AdminDataContext.Provider>
      </Content>
    </Layout>
  )
}
