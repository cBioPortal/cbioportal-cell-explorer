import { useState } from 'react'
import { Button, Popover, Progress, Tag, Typography } from 'antd'
import { CheckCircleFilled, CloseCircleFilled, ExclamationCircleFilled, InfoCircleOutlined, MinusCircleOutlined } from '@ant-design/icons'
import type { LadderStep, Readiness, ReadinessStatus, SectionView } from './readiness'
import HelpHeading from './HelpHeading'
import ReadinessDots from './ReadinessDots'
import { DOT_HEX, SECTION_LABEL, readinessText } from './readinessSections'
import type { DiagnosticSection } from './tabs/DiagnosticsTab'

const { Text } = Typography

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
            <Text strong={s.reached}>
              <HelpHeading label={s.label} help={s.meaning} />
            </Text>
            {s.progress && <Text type="secondary"> · {progressText(s.progress)}</Text>}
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

function Section({ view, onOpen }: { view: SectionView; onOpen: (tab: string, section?: DiagnosticSection, field?: string) => void }) {
  return (
    <div data-testid={`readiness-section-${view.key}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: '50%', background: DOT_HEX[view.color], flexShrink: 0 }} />
        <Text strong>{SECTION_LABEL[view.key]}</Text>
        <Text type="secondary">· {view.label}</Text>
      </div>
      <div style={{ marginLeft: 17, marginTop: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {view.rows.map((row) => (
          <div key={row.text} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span style={{ color: ROW_COLOR[row.status], display: 'inline-flex' }}>{ROW_ICON[row.status]}</span>
            {row.tab ? (
              <Button type="link" size="small" style={{ padding: 0, height: 'auto', fontSize: 12 }} onClick={() => onOpen(row.tab!, row.section)}>
                {row.text}
              </Button>
            ) : (
              <Text style={{ fontSize: 12 }}>{row.text}</Text>
            )}
          </div>
        ))}
        {view.ladder && <Ladder steps={view.ladder} onOpen={(tab, field) => onOpen(tab, undefined, field)} />}
        {view.note && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {view.note}
          </Text>
        )}
      </div>
    </div>
  )
}

const ROW_COLOR: Record<ReadinessStatus, string | undefined> = { ok: '#52c41a', warn: '#faad14', bad: '#ff4d4f', todo: '#bfbfbf', info: undefined }
const ROW_ICON: Record<ReadinessStatus, React.ReactNode> = {
  ok: <CheckCircleFilled />,
  warn: <ExclamationCircleFilled />,
  bad: <CloseCircleFilled />,
  todo: <MinusCircleOutlined />,
  info: <InfoCircleOutlined style={{ color: '#bfbfbf' }} />,
}

/**
 * The readiness dots (Explore, Metadata, Chat) as a button that opens the three sections. `compact` shows
 * only the dots, for a table row; otherwise a "Readiness" chip. Each row with a tab, and each missing ladder
 * item, calls `onOpen` and closes the popover.
 */
export default function ReadinessPopover({
  readiness,
  onOpen,
  compact = false,
}: {
  readiness: Readiness
  /** `field` comes from a ladder's missing item, for the tab to open on it. */
  onOpen: (tab: string, section?: DiagnosticSection, field?: string) => void
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const openTab = (tab: string, section?: DiagnosticSection, field?: string) => {
    setOpen(false)
    onOpen(tab, section, field)
  }
  const label = `Readiness: ${readinessText(readiness.statuses)}`
  const dots = <ReadinessDots statuses={readiness.statuses} />
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      title="Readiness"
      content={
        <div style={{ maxWidth: 400, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {readiness.sections.map((view) => (
            <Section key={view.key} view={view} onOpen={openTab} />
          ))}
        </div>
      }
    >
      {compact ? (
        <Button type="text" size="small" aria-label={label} aria-expanded={open} style={{ padding: '0 4px' }}>
          {dots}
        </Button>
      ) : (
        <Tag
          style={{ cursor: 'pointer', margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}
          role="button"
          tabIndex={0}
          aria-label={label}
          aria-expanded={open}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setOpen(true)
            }
          }}
        >
          Readiness {dots}
        </Tag>
      )}
    </Popover>
  )
}
