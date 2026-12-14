import { ArrowLeftOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'

/** "← Datasets"-style link above a detail page's title, back to its list. */
export default function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <ArrowLeftOutlined aria-hidden />
      <span>{label}</span>
    </Link>
  )
}
