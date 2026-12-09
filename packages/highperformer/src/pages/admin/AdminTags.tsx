import { useEffect, useState } from 'react'
import { Alert, Card, Table } from 'antd'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import { useAdminContext } from './useAdminData'
import type { AdminDataset } from './types'

interface Unmapped { name: string; dataset_count: number }

function datasetsWith(column: string, datasets: AdminDataset[]): AdminDataset[] {
  return datasets.filter((d) => d.metadata?.obs_columns.some((c) => c.name === column))
}

export default function AdminTags() {
  const { datasets, facets } = useAdminContext()
  const [unmapped, setUnmapped] = useState<Unmapped[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const res = await api.GET('/api/admin/facets/unmapped')
        if (!live) return
        if (res.data) setUnmapped(res.data.columns)
        else setFailed(true)
      } catch {
        if (live) setFailed(true)
      }
    })()
    return () => { live = false }
  }, [])

  const ordered = [...facets].sort((a, b) => a.order - b.order)

  return (
    <div>
      <h2>Tags</h2>
      {ordered.map((f) => (
        <Card key={f.key} title={f.label} size="small" style={{ marginBottom: 12 }}>
          {f.columns.map((c) => {
            const n = datasetsWith(c, datasets).length
            return <div key={c}>{`${c}: ${n} ${n === 1 ? 'dataset' : 'datasets'}`}</div>
          })}
        </Card>
      ))}
      <h3>Unused columns</h3>
      {failed && <Alert type="error" title="Could not load unused columns" />}
      {!failed && (
        <Table<Unmapped>
          size="small"
          pagination={false}
          rowKey="name"
          loading={unmapped == null}
          dataSource={unmapped ?? []}
          columns={[
            { title: 'Column', dataIndex: 'name' },
            { title: 'Datasets', dataIndex: 'dataset_count' },
          ]}
          expandable={{
            expandedRowRender: (r) => (
              <ul>
                {datasetsWith(r.name, datasets).map((d) => (
                  <li key={d.slug}>
                    <Link to={`/admin/datasets/${d.slug}?tab=tags`}>{d.name}</Link>
                  </li>
                ))}
              </ul>
            ),
          }}
        />
      )}
    </div>
  )
}
