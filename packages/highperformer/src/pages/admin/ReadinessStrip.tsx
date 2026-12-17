import { useState } from 'react'
import { Button, Popover, Progress, Space, Tag, Typography } from 'antd'
import { CheckCircleFilled, ExclamationCircleFilled, MinusCircleOutlined } from '@ant-design/icons'
import type { LadderStep, ReadinessItem, ReadinessStatus } from './readiness'
import type { DiagnosticSection } from './tabs/DiagnosticsTab'

const { Text } = Typography

const LOOK: Record<ReadinessStatus, { color?: string; icon?: React.ReactNode }> = {
  ok: { color: 'success', icon: <CheckCircleFilled /> },
  warn: { color: 'warning', icon: <ExclamationCircleFilled /> },
  todo: { color: 'default', icon: <MinusCircleOutlined /> },
  info: {},
}

const progressText = (p: { done: number; total: number }) => `${p.done} of ${p.total} done`

/** Each level in order, reached or not, with what the next one still needs. */
function Ladder({ steps, onOpen }: { steps: LadderStep[]; onOpen: (tab: string, field?: string) => void }) {
  return (
    <div data-testid="level-ladder" style={{ maxWidth: 380, display: 'flex', flexDirection: 'column', gap: 10 }}>
      {steps.map((s) => (
        <div key={s.level} style={{ display: 'flex', gap: 8 }}>
          <span style={{ paddingTop: 2 }}>
            {s.reached ? (
              <CheckCircleFilled style={{ color: '#52c41a' }} />
            ) : s.progress ? (
              <span role="img" aria-label={progressText(s.progress)} style={{ display: 'inline-flex' }}>
                <Progress type="circle" size={14} percent={(100 * s.progress.done) / s.progress.total} showInfo={false} strokeColor="#faad14" strokeWidth={18} />
              </span>
            ) : (
              <MinusCircleOutlined style={{ color: '#bfbfbf' }} />
            )}
          </span>
          <div>
            <Text strong={s.reached}>{s.label}</Text>
            {s.progress && <Text type="secondary"> · {progressText(s.progress)}</Text>}
            <div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {s.meaning}
              </Text>
            </div>
            {s.missing.length > 0 && (
              <div style={{ marginTop: 4 }}>
                <Text style={{ fontSize: 12 }}>Missing:</Text>
                {s.missing.map((m, i) => (
                  <div key={`${m.tab}-${m.field ?? ''}-${i}`}>
                    <Button type="link" size="small" style={{ padding: 0, height: 'auto', fontSize: 12 }} onClick={() => onOpen(m.tab, m.field ?? undefined)}>
                      {m.text}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

/** One line of what is done and what is left; each item opens the tab where it is changed, the level its ladder. */
export default function ReadinessStrip({
  items,
  onOpen,
}: {
  items: ReadinessItem[]
  /** `field` comes from a ladder's missing item, for the tab to open on it. */
  onOpen: (tab: string, section?: DiagnosticSection, field?: string) => void
}) {
  const [ladderOpen, setLadderOpen] = useState(false)
  return (
    <Space size={[4, 4]} wrap data-testid="readiness-strip">
      {items.map((item) => {
        // The Popover toggles the ladder on click; the keyboard opens it here.
        const activate = () => (item.ladder ? setLadderOpen(true) : onOpen(item.tab, item.section))
        const tag = (
          <Tag
            key={item.key}
            color={LOOK[item.status].color}
            icon={LOOK[item.status].icon}
            style={{ cursor: 'pointer', margin: 0 }}
            role={item.ladder ? 'button' : 'link'}
            tabIndex={0}
            onClick={item.ladder ? undefined : activate}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') activate()
            }}
          >
            {item.text}
          </Tag>
        )
        if (!item.ladder) return tag
        return (
          <Popover
            key={item.key}
            open={ladderOpen}
            onOpenChange={setLadderOpen}
            trigger="click"
            title="Readiness"
            content={
              <Ladder
                steps={item.ladder}
                onOpen={(tab, field) => {
                  setLadderOpen(false)
                  onOpen(tab, undefined, field)
                }}
              />
            }
          >
            {tag}
          </Popover>
        )
      })}
    </Space>
  )
}
