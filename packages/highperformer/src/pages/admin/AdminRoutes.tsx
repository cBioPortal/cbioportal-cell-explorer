import { Route, Routes } from 'react-router-dom'
import AdminLayout from './AdminLayout'
import AdminDatasets from './AdminDatasets'
import AdminDataset from './AdminDataset'
import AdminDatasources from './AdminDatasources'
import AdminTags from './AdminTags'
import AdminUsers from './AdminUsers'
import AdminUser from './AdminUser'
import AdminRoles from './AdminRoles'
import AdminLogs from './AdminLogs'
import AdminSettings from './AdminSettings'

export default function AdminRoutes() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<AdminDatasets />} />
        <Route path="datasets/:slug" element={<AdminDataset />} />
        <Route path="datasources" element={<AdminDatasources />} />
        <Route path="tags" element={<AdminTags />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="users/:id" element={<AdminUser />} />
        <Route path="roles" element={<AdminRoles />} />
        <Route path="logs" element={<AdminLogs />} />
        <Route path="settings" element={<AdminSettings />} />
      </Route>
    </Routes>
  )
}
