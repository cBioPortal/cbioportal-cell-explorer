import { useState } from 'react'
import { Button, Card, Descriptions, Typography } from 'antd'
import { Link } from 'react-router-dom'
import DatasetDetailsModal from './DatasetDetailsModal'
import type { AdminDataset } from './types'
import { useAdminContext } from './useAdminData'

const { Paragraph, Text } = Typography

/** The dataset's collection, slug and description, edited together in the Edit dataset dialog. */
export default function DatasetDetailsCard({ dataset }: { dataset: AdminDataset }) {
  const { collections } = useAdminContext()
  const [editing, setEditing] = useState(false)
  const collection = collections.find((c) => c.id === dataset.collection_id)
  const edit = () => setEditing(true)

  return (
    <Card size="small" title="Details" extra={<Button size="small" onClick={edit}>Edit</Button>} data-testid="dataset-details">
      <Descriptions
        column={1}
        size="small"
        colon={false}
        styles={{ label: { width: 140, whiteSpace: 'nowrap', paddingRight: 12 } }}
        items={[
          {
            key: 'collection',
            label: 'Collection',
            children: collection ? <Link to={`/admin/collections/${collection.slug}`}>{collection.name}</Link> : <Text type="secondary">No collection</Text>,
          },
          { key: 'slug', label: 'Slug', children: <Text code copyable>{dataset.slug}</Text> },
          {
            key: 'description',
            label: 'Description',
            children: dataset.description ? (
              <Paragraph ellipsis={{ rows: 2, expandable: true }} style={{ margin: 0 }}>
                {dataset.description}
              </Paragraph>
            ) : (
              <Text type="secondary">
                —{' '}
                <Button type="link" size="small" style={{ padding: 0, height: 'auto' }} onClick={edit}>
                  Add one
                </Button>
              </Text>
            ),
          },
        ]}
      />
      <DatasetDetailsModal dataset={dataset} open={editing} onClose={() => setEditing(false)} />
    </Card>
  )
}
