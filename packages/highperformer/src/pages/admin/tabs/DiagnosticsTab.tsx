import VersionTag from '../VersionTag'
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
  /** The selected version, tagged on this tab's main card; absent for the live version or a single version. */
  tagVersion?: number
  section: DiagnosticSection
  onSection: (section: DiagnosticSection) => void
}

/** Troubleshooting for the selected store: the zarr layout and browser profiling sessions. */
export default function DiagnosticsTab({ dataset, datasource, store, tagVersion, section, onSection }: Props) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16 }}>
        <Segmented
          value={section}
          onChange={(v) => onSection(v as DiagnosticSection)}
          options={DIAGNOSTIC_SECTIONS.map((s) => ({ value: s, label: LABELS[s] }))}
        />
        <VersionTag version={tagVersion} />
      </div>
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
