import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import AdminLayout from './AdminLayout'
import AdminDatasets from './AdminDatasets'
import AdminDataset from './AdminDataset'
import AdminDatasources from './AdminDatasources'
import AdminCollection from './AdminCollection'
import AdminFields from './AdminFields'
import AdminOntologyMapping from './AdminOntologyMapping'
import AdminReferenceData from './AdminReferenceData'
import AdminUsers from './AdminUsers'
import AdminUser from './AdminUser'
import AdminRoles from './AdminRoles'
import AdminRole from './AdminRole'
import AdminLogs from './AdminLogs'

/** Old Tags page links land on Fields, keeping their tab. */
export function TagsRedirect() {
  const { search } = useLocation()
  return <Navigate to={`/admin/fields${search}`} replace />
}

/** Settings held only the filters, which now sit at the top of the Fields page. */
export function SettingsRedirect() {
  return <Navigate to="/admin/fields" replace />
}

/** The Collections page folded into Datasets; each collection has its own page. */
export function CollectionsRedirect() {
  return <Navigate to="/admin" replace />
}

export default function AdminRoutes() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<AdminDatasets />} />
        <Route path="datasets/:slug" element={<AdminDataset />} />
        <Route path="datasources" element={<AdminDatasources />} />
        <Route path="collections" element={<CollectionsRedirect />} />
        <Route path="collections/:slug" element={<AdminCollection />} />
        <Route path="fields" element={<AdminFields />} />
        <Route path="ontology-mapping" element={<AdminOntologyMapping />} />
        <Route path="reference-data" element={<AdminReferenceData />} />
        <Route path="tags" element={<TagsRedirect />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="users/:id" element={<AdminUser />} />
        <Route path="roles" element={<AdminRoles />} />
        <Route path="roles/:name" element={<AdminRole />} />
        <Route path="logs" element={<AdminLogs />} />
        <Route path="settings" element={<SettingsRedirect />} />
      </Route>
    </Routes>
  )
}
