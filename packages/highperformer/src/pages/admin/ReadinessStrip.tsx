import { Space, Tag } from 'antd'
import type { Readiness } from './readiness'
import ReadinessPopover from './ReadinessPopover'
import type { DiagnosticSection } from './tabs/DiagnosticsTab'

/** The dataset page's readiness chip, then its access; the access label opens the Overview. */
export default function ReadinessStrip({
  readiness,
  onOpen,
}: {
  readiness: Readiness
  /** `field` comes from a ladder's missing item, for the tab to open on it. */
  onOpen: (tab: string, section?: DiagnosticSection, field?: string) => void
}) {
  return (
    <Space size={[4, 4]} wrap data-testid="readiness-strip">
      <ReadinessPopover readiness={readiness} onOpen={onOpen} />
      <Tag
        style={{ cursor: 'pointer', margin: 0 }}
        role="link"
        tabIndex={0}
        onClick={() => onOpen(readiness.access.tab)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onOpen(readiness.access.tab)
          }
        }}
      >
        {readiness.access.text}
      </Tag>
    </Space>
  )
}
