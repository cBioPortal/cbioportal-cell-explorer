import { Space, Tag } from 'antd'
import { CheckCircleFilled, ExclamationCircleFilled, MinusCircleOutlined } from '@ant-design/icons'
import type { ReadinessItem, ReadinessStatus } from './readiness'
import type { DiagnosticSection } from './tabs/DiagnosticsTab'

const LOOK: Record<ReadinessStatus, { color?: string; icon?: React.ReactNode }> = {
  ok: { color: 'success', icon: <CheckCircleFilled /> },
  warn: { color: 'warning', icon: <ExclamationCircleFilled /> },
  todo: { color: 'default', icon: <MinusCircleOutlined /> },
  info: {},
}

/** One line of what is done and what is left; each item opens the tab where it is changed. */
export default function ReadinessStrip({ items, onOpen }: { items: ReadinessItem[]; onOpen: (tab: string, section?: DiagnosticSection) => void }) {
  return (
    <Space size={[4, 4]} wrap data-testid="readiness-strip" style={{ marginBottom: 16 }}>
      {items.map((item) => (
        <Tag
          key={item.key}
          color={LOOK[item.status].color}
          icon={LOOK[item.status].icon}
          style={{ cursor: 'pointer', margin: 0 }}
          role="link"
          tabIndex={0}
          onClick={() => onOpen(item.tab, item.section)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onOpen(item.tab, item.section)
          }}
        >
          {item.text}
        </Tag>
      ))}
    </Space>
  )
}
