import { Tooltip } from 'antd'

/** The Cell Explorer schema doc. Placeholder: set this when the doc is published to link "schema" across the admin UI. */
export const SCHEMA_DOC_URL: string | null = null

/** The word "schema": a link to the schema doc once it has a URL, until then a hint that the doc is coming. */
export default function SchemaWord({ href = SCHEMA_DOC_URL }: { href?: string | null }) {
  if (href) return <a href={href} target="_blank" rel="noreferrer">schema</a>
  return (
    <Tooltip title="Schema documentation coming soon">
      <span style={{ textDecorationLine: 'underline', textDecorationStyle: 'dotted', cursor: 'help' }}>schema</span>
    </Tooltip>
  )
}
