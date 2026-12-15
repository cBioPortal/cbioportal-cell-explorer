import { Segmented } from 'antd'
import type { AdminStore } from '../storesApi'
import type { AdminDataset, AdminDatasource } from '../types'
import PerformanceTab from './PerformanceTab'
import StorageTab from './StorageTab'
import StrataTab from './StrataTab'

export const INSPECT_SECTIONS = ['strata', 'storage', 'performance'] as const
export type InspectSection = (typeof INSPECT_SECTIONS)[number]

const LABELS: Record<InspectSection, string> = { strata: 'Strata', storage: 'Storage', performance: 'Performance' }

interface Props {
  dataset: AdminDataset
  datasource: AdminDatasource | undefined
  store: AdminStore
  section: InspectSection
  onSection: (section: InspectSection) => void
}

/** Diagnostics for the selected store: strata tables, the zarr layout, and browser profiling sessions. */
export default function InspectTab({ dataset, datasource, store, section, onSection }: Props) {
  // The tabs that open the store afresh when the selection changes.
  const openedKey = `${store.datasource_id}/${store.path}`
  const needsSource = section !== 'performance'
  return (
    <div>
      <Segmented
        value={section}
        onChange={(v) => onSection(v as InspectSection)}
        options={INSPECT_SECTIONS.map((s) => ({ value: s, label: LABELS[s] }))}
        style={{ marginBottom: 16 }}
      />
      {needsSource && !datasource ? (
        <p>Datasource not found</p>
      ) : section === 'strata' ? (
        <StrataTab key={openedKey} dataset={dataset} datasource={datasource!} store={store} />
      ) : section === 'storage' ? (
        <StorageTab key={openedKey} dataset={dataset} datasource={datasource!} store={store} />
      ) : (
        <PerformanceTab dataset={dataset} store={store} />
      )}
    </div>
  )
}
