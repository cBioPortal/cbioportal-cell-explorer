import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Input, Modal, Typography, message } from 'antd'
import { deleteDataset } from './saveDataset'
import type { AdminDataset } from './types'
import { useAdminContext } from './useAdminData'

const { Paragraph } = Typography

/** Removes the catalogue entry after the admin types the slug; files in the datasource stay. */
export default function RemoveDataset({ dataset }: { dataset: AdminDataset }) {
  const { reload } = useAdminContext()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    setOpen(false)
    setTyped('')
    setError(null)
  }

  const remove = async () => {
    setBusy(true)
    setError(null)
    try {
      await deleteDataset(dataset.slug)
      message.success(`Removed ${dataset.name}`)
      await reload()
      navigate('/admin')
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <>
      <Paragraph>Removes this dataset and all its versions from the catalogue. Files in the datasource are not touched.</Paragraph>
      <Button danger onClick={() => setOpen(true)}>Remove dataset…</Button>
      <Modal
        open={open}
        title={`Remove ${dataset.name}?`}
        okText="Remove"
        okButtonProps={{ danger: true, disabled: typed !== dataset.slug }}
        confirmLoading={busy}
        onOk={remove}
        onCancel={close}
        destroyOnHidden
      >
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
        <Paragraph>
          Type <Typography.Text code>{dataset.slug}</Typography.Text> to confirm.
        </Paragraph>
        <Input aria-label={`Type ${dataset.slug} to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} />
      </Modal>
    </>
  )
}
