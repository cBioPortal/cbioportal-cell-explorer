import type { ReactNode } from 'react'
import { Alert, Button, Spin } from 'antd'
import useAppStore, { selectIsAdmin } from '../../store/useAppStore'
import { loginUrl } from '../../utils/loginUrl'
import { useAdminContext } from './useAdminData'

export default function AdminGate({ children }: { children: ReactNode }) {
  const authChecked = useAppStore((s) => s.authChecked)
  const user = useAppStore((s) => s.user)
  const isAdmin = useAppStore(selectIsAdmin)
  const backendProbed = useAppStore((s) => s.backendProbed)
  const authEnabled = useAppStore((s) => s.backendInfo?.auth_enabled)
  const { status, error } = useAdminContext()

  // Sign-in disabled: checkAuth() never runs, so authChecked would never flip.
  if (backendProbed && authEnabled !== true) return <div style={{ padding: 48 }}>Admin is not configured on this deployment</div>
  if (!authChecked) return <Spin style={{ margin: 48 }} />
  if (!user) {
    return (
      <div style={{ padding: 48 }}>
        <p>Sign in with an admin account</p>
        <Button type="primary" onClick={() => { window.location.href = loginUrl() }}>Sign in</Button>
      </div>
    )
  }
  if (!isAdmin || status === 'forbidden') return <div style={{ padding: 48 }}>Admin access required</div>
  if (status === 'not_configured') return <div style={{ padding: 48 }}>Admin is not configured on this deployment</div>
  if (status === 'error') return <Alert type="error" title={error ?? 'Failed to load admin data'} style={{ margin: 24 }} />
  if (status === 'loading') return <Spin style={{ margin: 48 }} />
  return <>{children}</>
}
