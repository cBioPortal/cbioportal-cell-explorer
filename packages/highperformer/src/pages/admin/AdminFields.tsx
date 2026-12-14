import { Tabs, Typography } from 'antd'
import { useSearchParams } from 'react-router-dom'
import FieldsList from './FieldsList'
import TagColumns from './TagColumns'
import MappingGrid from './MappingGrid'
import FiltersSettings from './FiltersSettings'
import { useAdminContext } from './useAdminData'

const TAB_KEYS = ['fields', 'filters', 'mapping', 'columns']

/**
 * The fields behind the catalogue, across all datasets: Fields lists them all,
 * Filters chooses which the homepage filters by, the Mapping grid edits the column
 * or constant each dataset uses for them, Columns lists what is left over.
 */
export default function AdminFields() {
  const { datasets, collections, fields } = useAdminContext()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') ?? 'fields'
  const active = TAB_KEYS.includes(requested) ? requested : 'fields'

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>Fields</Typography.Title>
      <Tabs
        activeKey={active}
        onChange={(key) => setParams({ tab: key }, { replace: true })}
        items={[
          { key: 'fields', label: 'Fields', children: <FieldsList /> },
          { key: 'filters', label: 'Filters', children: <FiltersSettings /> },
          { key: 'mapping', label: 'Mapping', children: <MappingGrid datasets={datasets} collections={collections} fields={fields} /> },
          { key: 'columns', label: 'Columns', children: <TagColumns datasets={datasets} fields={fields} /> },
        ]}
      />
    </div>
  )
}
