import { Tabs, Typography } from 'antd'
import { useSearchParams } from 'react-router-dom'
import OntologyDatasets from './OntologyDatasets'
import OntologySources from './OntologySources'

const TAB_KEYS = ['datasets', 'sources']

/** Our datasets' ontology state, and the reference ontologies behind it. */
export default function AdminOntology() {
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') ?? 'datasets'
  // The old ?tab=search and ?tab=coverage links land on Datasets too.
  const active = TAB_KEYS.includes(requested) ? requested : 'datasets'

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>Ontology</Typography.Title>
      <Typography.Paragraph type="secondary">
        Our datasets' ontology mapping, and the reference ontologies it uses.
      </Typography.Paragraph>
      <Tabs
        activeKey={active}
        onChange={(key) => {
          const next = new URLSearchParams(params)
          next.set('tab', key)
          setParams(next, { replace: true })
        }}
        items={[
          { key: 'datasets', label: 'Datasets', children: <OntologyDatasets /> },
          { key: 'sources', label: 'Sources', children: <OntologySources /> },
        ]}
      />
    </div>
  )
}
