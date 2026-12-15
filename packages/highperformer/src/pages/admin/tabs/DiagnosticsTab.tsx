import { Segmented } from 'antd'
import type { AdminStore } from '../storesApi'
import type { AdminDataset, AdminDatasource } from '../types'
import PerformanceTab from './PerformanceTab'
import StorageTab from './StorageTab'

export const DIAGNOSTIC_SECTIONS = ['storage', 'performance'] as const
export type DiagnosticSection = (typeof DIAGNOSTIC_SECTIONS)[number]

const LABELS: Record<DiagnosticSection, string> = { storage: 'Storage', performance: 'Performance' }

interface Props {
  dataset: AdminDataset
  datasource: AdminDatasource | undefined
  store: AdminStore
  section: DiagnosticSection
  onSection: (section: DiagnosticSection) => void
}

/** Troubleshooting for the selected store: the zarr layout and browser profiling sessions. */
export default function DiagnosticsTab({ dataset, datasource, store, section, onSection }: Props) {
  return (
    <div>
      <Segmented
        value={section}
        onChange={(v) => onSection(v as DiagnosticSection)}
        options={DIAGNOSTIC_SECTIONS.map((s) => ({ value: s, label: LABELS[s] }))}
        style={{ marginBottom: 16 }}
      />
      {section === 'performance' ? (
        <PerformanceTab dataset={dataset} store={store} />
      ) : !datasource ? (
        <p>Datasource not found</p>
      ) : (
        // Opens the store afresh when the selection changes.
        <StorageTab key={`${store.datasource_id}/${store.path}`} dataset={dataset} datasource={datasource} store={store} />
      )}
    </div>
  )
}
