import { Typography } from 'antd'
import OntologyDatasets from './OntologyDatasets'

/** How our datasets' values map to ontology terms, across the catalogue. */
export default function AdminOntologyMapping() {
  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>Ontology mapping</Typography.Title>
      <Typography.Paragraph type="secondary">
        How each dataset's values map to ontology terms.
      </Typography.Paragraph>
      <OntologyDatasets />
    </div>
  )
}
