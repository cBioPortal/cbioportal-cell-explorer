import type { ReactNode } from 'react'
import { Tooltip, Typography } from 'antd'
import {
  ApiOutlined,
  CheckCircleOutlined,
  GlobalOutlined,
  LockOutlined,
  MessageOutlined,
  MinusCircleOutlined,
  QuestionCircleOutlined,
  TableOutlined,
  WarningFilled,
} from '@ant-design/icons'
import { harvestState, relativeTime, strataState } from './adminFormat'
import type { AdminDataset } from './types'

const { Text } = Typography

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

export function Harvest({ d }: { d: AdminDataset }) {
  const h = harvestState(d.metadata)
  if (h.kind === 'unknown') {
    return (
      <Icon label="Never harvested" tip="Never harvested. Run a metadata refresh.">
        <MinusCircleOutlined style={{ color: WARN }} />
      </Icon>
    )
  }
  if (h.kind === 'error') {
    return (
      <Icon label="Harvest error" tip={<>{h.error || 'Harvest failed'}<br />{relativeTime(h.at)}</>}>
        <WarningFilled style={{ color: DANGER }} />
      </Icon>
    )
  }
  return (
    <Icon label="Harvested" tip={`Harvested ${relativeTime(h.at)}`}>
      <CheckCircleOutlined style={{ color: MUTED }} />
    </Icon>
  )
}

export function Strata({ d }: { d: AdminDataset }) {
  // Without a good harvest, the strata state says nothing new.
  if (harvestState(d.metadata).kind !== 'ok') return <Text type="secondary">—</Text>
  const state = strataState(d.metadata)
  if (state === 'none') return <Text type="secondary">none</Text>
  if (state === 'unknown') {
    return (
      <Icon label="Strata unknown" tip="Not read yet, or the read failed. Run a metadata refresh, then check the server logs.">
        <QuestionCircleOutlined style={{ color: WARN }} />
      </Icon>
    )
  }
  const s = d.metadata!.strata!
  const tip = [
    s.atomic ? `grouping table: ${plural(s.atomic.n_strata, 'group')}` : null,
    s.coarse.length ? plural(s.coarse.length, 'shortcut table') : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <Icon label="Strata tables" tip={tip}>
      <TableOutlined style={{ color: MUTED }} />
    </Icon>
  )
}
