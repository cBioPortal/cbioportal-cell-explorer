import { Tabs, Typography } from 'antd'
import { useSearchParams } from 'react-router-dom'
import OntologyCoverage from './OntologyCoverage'
import OntologySearch from './OntologySearch'

const TAB_KEYS = ['search', 'coverage']

/** Find datasets by ontology term, and see how much of each dataset is mapped. */
export default function AdminOntology() {
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') ?? 'search'
  const active = TAB_KEYS.includes(requested) ? requested : 'search'

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>Ontology</Typography.Title>
      <Typography.Paragraph type="secondary">
        Find datasets by ontology term and see how much of each dataset is mapped.
      </Typography.Paragraph>
      <Tabs
        activeKey={active}
        onChange={(key) => {
          const next = new URLSearchParams(params)
          next.set('tab', key)
          setParams(next, { replace: true })
        }}
        items={[
          { key: 'search', label: 'Search', children: <OntologySearch /> },
          { key: 'coverage', label: 'Coverage', children: <OntologyCoverage /> },
        ]}
      />
    </div>
  )
}
