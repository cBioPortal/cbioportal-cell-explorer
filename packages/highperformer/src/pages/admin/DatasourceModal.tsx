import { useState } from 'react'
import { Alert, Form, Input, Modal, Select } from 'antd'
import { createDatasource, updateDatasource } from './datasourcesApi'
import type { AdminDatasource } from './types'
import { useAdminContext } from './useAdminData'

type Values = { name: string; type: AdminDatasource['type']; base_url: string; internal_base_url?: string | null; credential_ref?: string | null }

const TYPES: AdminDatasource['type'][] = ['s3_cloudfront', 'http_token']
const orNull = (v: string | null | undefined) => v?.trim() || null

/** Add a datasource, or edit one (its type is fixed once created). */
export default function DatasourceModal({ datasource, open, onClose }: { datasource?: AdminDatasource; open: boolean; onClose: () => void }) {
  const { reload } = useAdminContext()
  const [form] = Form.useForm<Values>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    setError(null)
    onClose()
  }

  const onFinish = async (v: Values) => {
    setSaving(true)
    setError(null)
    const fields = { name: v.name.trim(), base_url: v.base_url.trim(), internal_base_url: orNull(v.internal_base_url), credential_ref: orNull(v.credential_ref) }
    try {
      if (datasource) await updateDatasource(datasource.id, fields)
      else await createDatasource({ ...fields, type: v.type })
      await reload()
      close()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title={datasource ? 'Edit datasource' : 'Add datasource'}
      okText="Save"
      onOk={() => form.submit()}
      onCancel={close}
      confirmLoading={saving}
      destroyOnHidden
    >
      <Form<Values> form={form} layout="vertical" onFinish={onFinish} initialValues={datasource ?? undefined}>
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
        <Form.Item label="Name" name="name" rules={[{ required: true, message: 'Name is required' }]}>
          <Input />
        </Form.Item>
        <Form.Item
          label="Type"
          name="type"
          extra={datasource ? "The type can't be changed." : undefined}
          rules={[{ required: true, message: 'Pick a type' }]}
        >
          <Select disabled={!!datasource} options={TYPES.map((t) => ({ value: t, label: t }))} />
        </Form.Item>
        <Form.Item label="Public URL" name="base_url" rules={[{ required: true, message: 'Public URL is required' }]}>
          <Input />
        </Form.Item>
        <Form.Item label="Internal URL" name="internal_base_url">
          <Input />
        </Form.Item>
        <Form.Item label="Credential ref" name="credential_ref">
          <Input />
        </Form.Item>
      </Form>
    </Modal>
  )
}
