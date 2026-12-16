import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EditOutlined } from '@ant-design/icons'
import { Button, Select, Typography } from 'antd'
import { useDatasetSave } from './tabs/ConfigControls'
import type { AdminDataset } from './types'
import { useAdminContext } from './useAdminData'

const { Text } = Typography

/** The dataset's collection (a link to its page) with a picker to move it, or take it out of any. */
export default function CollectionEditor({ dataset, collection }: { dataset: AdminDataset; collection: string | null }) {
  const { collections } = useAdminContext()
  const slug = collections.find((c) => c.id === dataset.collection_id)?.slug
  const { saving, save } = useDatasetSave(dataset)
  const [picking, setPicking] = useState(false)

  if (picking) {
    return (
      <Select
        aria-label="Collection"
        size="small"
        autoFocus
        defaultOpen
        loading={saving}
        value={dataset.collection_id ?? null}
        style={{ minWidth: 220 }}
        popupMatchSelectWidth={false}
        options={[{ value: null, label: 'No collection' }, ...collections.map((c) => ({ value: c.id, label: c.name }))]}
        onChange={async (id: string | null) => {
          if ((await save({ collection_id: id })) == null) setPicking(false)
        }}
        onBlur={() => !saving && setPicking(false)}
      />
    )
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
      {collection && slug ? <Link to={`/admin/collections/${slug}`}>{collection}</Link> : collection ? <Text>{collection}</Text> : <Text type="secondary">No collection</Text>}
      <Button type="text" size="small" style={{ padding: '0 4px', height: 'auto' }} icon={<EditOutlined />} onClick={() => setPicking(true)} aria-label="Change collection" />
    </span>
  )
}
