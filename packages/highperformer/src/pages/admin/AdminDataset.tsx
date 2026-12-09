import { Tabs } from 'antd'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import ConfigTab from './tabs/ConfigTab'
import InfoTab from './tabs/InfoTab'
import StrataTab from './tabs/StrataTab'
import TagsTab from './tabs/TagsTab'
import { useAdminContext } from './useAdminData'

const TAB_KEYS = ['info', 'config', 'tags', 'strata']

export default function AdminDataset() {
  const { slug } = useParams<{ slug: string }>()
  const { datasets, collections, datasources } = useAdminContext()
  const [params, setParams] = useSearchParams()
  const dataset = datasets.find((d) => d.slug === slug)

  if (!dataset) {
    return (
      <div>
        <p>No dataset with slug {slug}</p>
        <Link to="/admin">Back to datasets</Link>
      </div>
    )
  }

  const requested = params.get('tab') ?? 'info'
  const active = TAB_KEYS.includes(requested) ? requested : 'info'

  const datasource = datasources.find((d) => d.id === dataset.datasource_id)

  const items = [
    { key: 'info', label: 'Info', children: <InfoTab dataset={dataset} collections={collections} datasources={datasources} /> },
    { key: 'config', label: 'Config', children: <ConfigTab dataset={dataset} /> },
    { key: 'tags', label: 'Tags', children: <TagsTab dataset={dataset} /> },
    { key: 'strata', label: 'Strata', children: datasource ? <StrataTab dataset={dataset} datasource={datasource} /> : <p>Datasource not found</p> },
  ]

  return (
    <div>
      <p><Link to="/admin">← Datasets</Link></p>
      <h2>{dataset.name}</h2>
      <Tabs
        key={dataset.slug}
        activeKey={active}
        onChange={(key) => setParams({ tab: key }, { replace: true })}
        items={items}
      />
    </div>
  )
}
