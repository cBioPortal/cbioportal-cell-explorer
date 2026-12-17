import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Form, Input, Modal, Select, Typography } from 'antd'
import { createDataset } from './saveDataset'
import { SLUG_RULE, slugify } from './slugify'
import { useAdminContext } from './useAdminData'

const { Text } = Typography

type Values = { datasource_id: string; path: string; name: string; slug: string; collection_id: string | null; description?: string }

/** Register a dataset by datasource and path; it starts private with chat off and opens on success. */
export default function AddDatasetModal({ open, onClose, collectionId = null }: {
  open: boolean
  onClose: () => void
  /** Preselects the collection, e.g. when adding from a collection's page. */
  collectionId?: string | null
}) {
  const { datasources, collections, reload } = useAdminContext()
  const navigate = useNavigate()
  const [form] = Form.useForm<Values>()
  const [slugEdited, setSlugEdited] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    form.resetFields()
    setSlugEdited(false)
    setError(null)
    onClose()
  }

  const onFinish = async (v: Values) => {
    setSaving(true)
    setError(null)
    try {
      const d = await createDataset({
        datasource_id: v.datasource_id,
        name: v.name.trim(),
        slug: v.slug.trim(),
        path: v.path.trim(),
        collection_id: v.collection_id ?? null,
        description: v.description?.trim() || null,
      })
      await reload()
      close()
      navigate(`/admin/datasets/${d.slug}`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Add dataset"
      okText="Add"
      onOk={() => form.submit()}
      onCancel={close}
      confirmLoading={saving}
      destroyOnHidden
    >
      <Form<Values>
        form={form}
        layout="vertical"
        onFinish={onFinish}
        initialValues={{ datasource_id: datasources.length === 1 ? datasources[0].id : undefined, collection_id: collectionId }}
        onValuesChange={(changed: Partial<Values>) => {
          if ('slug' in changed) setSlugEdited(true)
          else if ('name' in changed && !slugEdited) form.setFieldValue('slug', slugify(changed.name ?? ''))
        }}
      >
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
        <Form.Item label="Datasource" name="datasource_id" rules={[{ required: true, message: 'Pick a datasource' }]}>
          <Select options={datasources.map((s) => ({ value: s.id, label: s.name }))} />
        </Form.Item>
        <Form.Item label="Path" name="path" rules={[{ required: true, message: 'Path is required' }]}>
          <Input placeholder="e.g. my-dataset.zarr" />
        </Form.Item>
        <Form.Item label="Name" name="name" rules={[{ required: true, message: 'Name is required' }]}>
          <Input />
        </Form.Item>
        <Form.Item label="Slug" name="slug" extra="Used in links. It can't be changed later." rules={[{ required: true, message: 'Slug is required' }, SLUG_RULE]}>
          <Input />
        </Form.Item>
        <Form.Item label="Collection" name="collection_id">
          <Select options={[{ value: null, label: 'No collection' }, ...collections.map((c) => ({ value: c.id, label: c.name }))]} />
        </Form.Item>
        <Form.Item label="Description" name="description">
          <Input.TextArea autoSize={{ minRows: 2 }} />
        </Form.Item>
        <Text type="secondary">It starts private, with chat off.</Text>
      </Form>
    </Modal>
  )
}
