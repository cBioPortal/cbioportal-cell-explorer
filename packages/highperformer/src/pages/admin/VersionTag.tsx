import { Tag } from 'antd'

/**
 * Marks a card or tab whose content follows the selected version. Nothing
 * when `version` is absent (a dataset with one version), so untagged parts
 * read as the same for every version.
 */
export default function VersionTag({ version, prefix = 'Version' }: { version?: number; prefix?: string }) {
  if (version == null) return null
  return (
    <Tag color="gold" style={{ marginLeft: 8, marginInlineEnd: 0, fontWeight: 400 }} title="Follows the version picked at the top of the page">
      {prefix} {version}
    </Tag>
  )
}
