import { Typography } from 'antd'
import OntologySources from './OntologySources'

/** The reference ontologies and gene lists Cell Explorer maps against. */
export default function AdminReferenceData() {
  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>Reference data</Typography.Title>
      <Typography.Paragraph type="secondary">
        The ontology and gene list versions Cell Explorer maps against.
      </Typography.Paragraph>
      <OntologySources />
    </div>
  )
}
