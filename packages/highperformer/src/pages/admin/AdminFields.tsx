import { Space, Tabs, Typography } from 'antd'
import { useSearchParams } from 'react-router-dom'
import FieldsList from './FieldsList'
import TagColumns from './TagColumns'
import MappingGrid from './MappingGrid'
import FiltersSettings from './FiltersSettings'
import { useAdminContext } from './useAdminData'

const TAB_KEYS = ['fields', 'mapping', 'columns']

/**
 * The fields behind the catalogue, across all datasets: Fields lists them all,
 * under the homepage filters (which of them the homepage filters by); the Mapping
 * grid edits the column or constant each dataset uses for them; Columns lists
 * what is left over. The old ?tab=filters opens Fields.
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
          {
            key: 'fields',
            label: 'Fields',
            children: (
              <Space orientation="vertical" size={32} style={{ width: '100%' }}>
                <FieldsList />
                <FiltersSettings />
              </Space>
            ),
          },
          { key: 'mapping', label: 'Mapping', children: <MappingGrid datasets={datasets} collections={collections} fields={fields} /> },
          { key: 'columns', label: 'Columns', children: <TagColumns datasets={datasets} fields={fields} /> },
        ]}
      />
    </div>
  )
}
