import type { ReactNode } from 'react'
import { Tooltip } from 'antd'
import { ApiOutlined, GlobalOutlined, LockOutlined, MessageOutlined } from '@ant-design/icons'
import type { AdminDataset } from './types'

// Quiet grey for "fine", colour only for things that need a look.
export const MUTED = '#bfbfbf'
export const WARN = '#d48806'
export const DANGER = '#cf1322'

export const plural = (n: number, word: string) =>
  `${typeof n === 'number' ? n.toLocaleString() : String(n)} ${word}${n === 1 ? '' : 's'}`

export function Icon({ label, tip, children }: { label: string; tip: ReactNode; children: ReactNode }) {
  return (
    <Tooltip title={tip}>
      <span aria-label={label} role="img" style={{ display: 'inline-flex', alignItems: 'center', verticalAlign: 'middle' }}>
        {children}
      </span>
    </Tooltip>
  )
}

/** "lab, core", or a note that a private dataset has no roles (only admins can open it). */
export function rolesText(d: AdminDataset): string {
  return d.required_roles.join(', ') || 'no roles set'
}

export function PrivateIcon({ d }: { d: AdminDataset }) {
  return (
    <Icon label={`Private: ${rolesText(d)}`} tip={`Private · ${rolesText(d)}`}>
      <LockOutlined style={{ color: WARN }} />
    </Icon>
  )
}

export function Features({ d }: { d: AdminDataset }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, verticalAlign: 'middle' }}>
      {d.chat_enabled && (
        <Icon label="Chat" tip="Chat on">
          <MessageOutlined style={{ color: MUTED }} />
        </Icon>
      )}
      {d.anonymous_chat && (
        <Icon label="Anonymous chat" tip="Chat without signing in">
          <GlobalOutlined style={{ color: WARN }} />
        </Icon>
      )}
      {d.mcp_enabled && (
        <Icon label="MCP" tip="MCP on">
          <ApiOutlined style={{ color: MUTED }} />
        </Icon>
      )}
    </span>
  )
}
