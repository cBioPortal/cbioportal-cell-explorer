import { useState } from 'react'
import { Alert, Form, Input, Modal } from 'antd'
import { createCollection, updateCollection } from './collectionsApi'
import { SLUG_RULE, slugify } from './slugify'
import type { AdminCollection } from './types'
import { useAdminContext } from './useAdminData'

const FIELDS = [
  ['name', 'Name'],
  ['slug', 'Slug'],
  ['description', 'Description'],
  ['publication_url', 'Publication URL'],
  ['publication_citation', 'Citation'],
  ['license_name', 'Licence name'],
  ['license_url', 'Licence URL'],
  ['source_url', 'Source URL'],
  ['attribution_note', 'Attribution note'],
] as const

type Key = (typeof FIELDS)[number][0]
type Values = Partial<Record<Key, string | null>>

/** Add a collection, or edit one; the slug follows the name until edited. */
export default function CollectionModal({ collection, open, onClose, onSaved }: {
  collection?: AdminCollection
  open: boolean
  onClose: () => void
  /** Called with the saved collection, after the reload and before closing. */
  onSaved?: (c: AdminCollection) => void
}) {
  const { reload } = useAdminContext()
  const [form] = Form.useForm<Values>()
  const [slugEdited, setSlugEdited] = useState(!!collection)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    setError(null)
    form.resetFields()
    onClose()
  }

  const onFinish = async (v: Values) => {
    const body = Object.fromEntries(FIELDS.map(([k]) => [k, v[k]?.trim() || null])) as Record<Key, string | null>
    setSaving(true)
    setError(null)
    try {
      const name = body.name ?? ''
      const slug = body.slug ?? ''
      const saved = collection
        ? await updateCollection(collection.slug, { ...body, name, slug })
        : await createCollection({ ...body, name, slug })
      await reload()
      onSaved?.(saved)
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
      title={collection ? 'Edit collection' : 'Add collection'}
      okText="Save"
      onOk={() => form.submit()}
      onCancel={close}
      confirmLoading={saving}
      destroyOnHidden
    >
      <Form<Values>
        form={form}
        layout="vertical"
        onFinish={onFinish}
        initialValues={collection ?? undefined}
        onValuesChange={(changed: Values) => {
          if ('slug' in changed) setSlugEdited(true)
          else if ('name' in changed && !slugEdited) form.setFieldValue('slug', slugify(changed.name ?? ''))
        }}
      >
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
        {FIELDS.map(([k, label]) => (
          <Form.Item
            key={k}
            label={label}
            name={k}
            rules={k === 'name' ? [{ required: true, message: `${label} is required` }] : k === 'slug' ? [{ required: true, message: `${label} is required` }, SLUG_RULE] : undefined}
          >
            {k === 'description' || k === 'publication_citation' || k === 'attribution_note' ? <Input.TextArea autoSize={{ minRows: 1 }} /> : <Input />}
          </Form.Item>
        ))}
      </Form>
    </Modal>
  )
}
