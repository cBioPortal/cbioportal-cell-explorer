import { Tabs, Typography } from 'antd'
import { useSearchParams } from 'react-router-dom'
import TagColumns from './TagColumns'
import MappingGrid from './MappingGrid'
import { useAdminContext } from './useAdminData'

const TAB_KEYS = ['mapping', 'columns']

/**
 * The tags behind the catalogue filters, across all datasets: the Mapping grid
 * edits each dataset's filter columns, Columns lists what is left over.
 */
export default function AdminTags() {
  const { datasets, collections, facets } = useAdminContext()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') ?? 'mapping'
  const active = TAB_KEYS.includes(requested) ? requested : 'mapping'

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>Tags</Typography.Title>
      <Tabs
        activeKey={active}
        onChange={(key) => setParams({ tab: key }, { replace: true })}
        items={[
          { key: 'mapping', label: 'Mapping', children: <MappingGrid datasets={datasets} collections={collections} facets={facets} /> },
          { key: 'columns', label: 'Columns', children: <TagColumns datasets={datasets} facets={facets} /> },
        ]}
      />
    </div>
  )
}
