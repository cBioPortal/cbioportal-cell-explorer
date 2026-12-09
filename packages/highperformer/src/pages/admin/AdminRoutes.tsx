import { Route, Routes } from 'react-router-dom'
import AdminLayout from './AdminLayout'
import AdminDatasets from './AdminDatasets'
import AdminDataset from './AdminDataset'

// Placeholders; replaced by the real pages in later tasks.
const Placeholder = ({ name }: { name: string }) => <div>{name}</div>

export default function AdminRoutes() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<AdminDatasets />} />
        <Route path="datasets/:slug" element={<AdminDataset />} />
        <Route path="tags" element={<Placeholder name="Tags" />} />
      </Route>
    </Routes>
  )
}
