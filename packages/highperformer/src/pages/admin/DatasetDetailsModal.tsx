import { useState } from 'react'
import { Alert, Button, Form, Input, Modal, Select, Space, Typography } from 'antd'
import { useDatasetSave } from './tabs/ConfigControls'
import type { AdminDataset } from './types'
import { useAdminContext } from './useAdminData'

const { Text } = Typography

type Values = { name: string; collection_id: string | null; description?: string | null }

/** Edit a dataset's name, collection and description in one form; the slug is fixed. */
export default function DatasetDetailsModal({ dataset, open, onClose }: { dataset: AdminDataset; open: boolean; onClose: () => void }) {
  // While a save runs the dialog stays open, so a failure has somewhere to show.
  const { saving } = useDatasetSave(dataset)
  return (
    <Modal
      open={open}
      title="Edit dataset"
      onCancel={onClose}
      closable={!saving}
      keyboard={!saving}
      mask={{ closable: !saving }}
      footer={null}
      destroyOnHidden
    >
      {/* A fresh form each time it opens, so it always starts from the saved values. */}
      {open && <DetailsForm dataset={dataset} onClose={onClose} />}
    </Modal>
  )
}

function DetailsForm({ dataset, onClose }: { dataset: AdminDataset; onClose: () => void }) {
  const { collections } = useAdminContext()
  const { saving, save } = useDatasetSave(dataset)
  const [error, setError] = useState<string | null>(null)

  const onFinish = async (v: Values) => {
    setError(null)
    const failed = await save(
      { name: v.name.trim(), collection_id: v.collection_id ?? null, description: v.description?.trim() || null },
      { toastError: false },
    )
    if (failed) setError(failed)
    else onClose()
  }

  return (
    <Form<Values>
      layout="vertical"
      onFinish={onFinish}
      initialValues={{ name: dataset.name, collection_id: dataset.collection_id ?? null, description: dataset.description ?? '' }}
    >
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
      <Form.Item label="Name" name="name" rules={[{ required: true, whitespace: true, message: 'Name is required' }]}>
        <Input />
      </Form.Item>
      <Form.Item label="Collection" name="collection_id">
        <Select options={[{ value: null, label: 'No collection' }, ...collections.map((c) => ({ value: c.id, label: c.name }))]} />
      </Form.Item>
      <Form.Item label="Description" name="description">
        <Input.TextArea autoSize={{ minRows: 2 }} />
      </Form.Item>
      <Form.Item label="Slug" extra="Used in links. It can't be changed.">
        <Text code>{dataset.slug}</Text>
      </Form.Item>
      <Space style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button type="primary" htmlType="submit" loading={saving}>Save</Button>
      </Space>
    </Form>
  )
}
