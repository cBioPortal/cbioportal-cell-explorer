import type { ReactNode } from 'react'
import { QuestionCircleOutlined } from '@ant-design/icons'
import { Tooltip } from 'antd'

/** A table header or label with a "?" icon whose tooltip explains it. */
export default function HelpHeading({ label, help }: { label: string; help: ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {label}
      <Tooltip title={help}>
        <QuestionCircleOutlined
          aria-label={`About ${label}`}
          role="img"
          tabIndex={0}
          style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12, cursor: 'help' }}
        />
      </Tooltip>
    </span>
  )
}
