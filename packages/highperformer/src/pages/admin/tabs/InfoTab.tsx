import { Alert, Descriptions, Tag } from 'antd'
import { Link } from 'react-router-dom'
import { collectionName, harvestState } from '../adminFormat'
import type { AdminCollection, AdminDataset, AdminDatasource } from '../types'

interface Props {
  dataset: AdminDataset
  collections: AdminCollection[]
  datasources: AdminDatasource[]
}

const DASH = '—'

export default function InfoTab({ dataset, collections, datasources }: Props) {
  const source = datasources.find((s) => s.id === dataset.datasource_id)
  const md = dataset.metadata
  const harvest = harvestState(md)
  const list = (xs: string[] | undefined) => (xs && xs.length ? xs.join(', ') : DASH)

  return (
    <>
      <Descriptions bordered column={1} size="small">
        <Descriptions.Item label="Name">{dataset.name}</Descriptions.Item>
        <Descriptions.Item label="Slug">{dataset.slug}</Descriptions.Item>
        <Descriptions.Item label="Description">{dataset.description ?? DASH}</Descriptions.Item>
        <Descriptions.Item label="Collection">
          {collectionName(dataset.collection_id, collections) ?? DASH}
        </Descriptions.Item>
        <Descriptions.Item label="Datasource">{source?.name ?? DASH}</Descriptions.Item>
        <Descriptions.Item label="Path">{dataset.path}</Descriptions.Item>
        <Descriptions.Item label="URL">
          {source ? `${source.base_url}/${dataset.path}` : DASH}
        </Descriptions.Item>
        <Descriptions.Item label="Access">
          <Tag>{dataset.is_public ? 'public' : 'private'}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="Required roles">{list(dataset.required_roles)}</Descriptions.Item>
        <Descriptions.Item label="Harvest">
          {harvest.kind === 'unknown' ? 'unknown' : harvest.kind}
        </Descriptions.Item>
        <Descriptions.Item label="Fetched at">{md?.fetched_at ?? DASH}</Descriptions.Item>
        <Descriptions.Item label="Last attempt">{md?.last_attempt_at ?? DASH}</Descriptions.Item>
        <Descriptions.Item label="obsm keys">{list(md?.obsm_keys)}</Descriptions.Item>
        <Descriptions.Item label="Layers">{list(md?.layers)}</Descriptions.Item>
        <Descriptions.Item label="X dtype">{md?.x_dtype ?? DASH}</Descriptions.Item>
        <Descriptions.Item label="X encoding">{md?.x_encoding ?? DASH}</Descriptions.Item>
        <Descriptions.Item label="Zarr version">{md?.zarr_version ?? DASH}</Descriptions.Item>
      </Descriptions>
      {harvest.kind === 'error' && (
        <Alert style={{ marginTop: 12 }} type="error" showIcon message="Harvest failed" description={harvest.error} />
      )}
      <p style={{ marginTop: 12 }}>
        <Link to={`/view?dataset=${encodeURIComponent(dataset.slug)}`}>Open in viewer</Link>
      </p>
    </>
  )
}
