import { useMemo, useState } from 'react'
import { Alert, Button, Descriptions, Input, Select, Space, Tabs, Tag, Typography } from 'antd'
import type { CategoricalCodes } from '@cbioportal-cell-explorer/zarrstore'
import { formatBytes } from '../../../utils/shardIndex'
import type { DatasetStores } from '../openDatasetStores'
import { readSize } from '../rawSample'
import { plural } from '../statusIcons'
import { addStore, type AdminStore } from '../storesApi'
import { SMALL_GROUP } from '../strataTree'
import {
  buildMemoryBytes, buildScript, cirroValues, countGroups, countLabelSubset, countSubset, defaultStrataPath,
  missingShare, planProblems, strataYaml, tableBytes, type GroupCount, type StrataPlan,
} from '../strataPlan'
import type { AdminDataset } from '../types'

const { Text, Paragraph } = Typography

interface Props {
  dataset: AdminDataset
  store: AdminStore
  /** new: no strata yet, build a grouping table and shortcut tables. shortcut: add shortcut tables to existing strata. */
  mode: 'new' | 'shortcut'
  /** The grouping table's labels and cell counts (shortcut mode). */
  counts?: { stratumKeys: string[][]; nCells: ArrayLike<number> } | null
  openStores: () => Promise<DatasetStores>
  onStoreAdded: (id: string) => void
}

interface Read {
  columns: string[]
  keys: Int32Array[]
  nCells: number[]
  total: GroupCount
  missing: Record<string, number>
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

function Count({ c }: { c: GroupCount }) {
  return (
    <Space size={12}>
      <span>{plural(c.groups, 'group')}</span>
      <Text type={c.small ? 'warning' : 'secondary'}>{`${c.small} under ${SMALL_GROUP} cells`}</Text>
    </Space>
  )
}

function Copyable({ text }: { text: string }) {
  return (
    <Paragraph copyable={{ text }} style={{ marginBottom: 0 }}>
      <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{text}</pre>
    </Paragraph>
  )
}

/**
 * Plans strata tables for the selected store: counts groups in the browser from
 * the chosen columns' category codes, checks the plan the way build-strata does,
 * and exports the config, a build script and the Cirro values. The build goes
 * into a copy at a new path, added here as a store to compare and activate.
 */
export default function StrataPlanner({ dataset, store, mode, counts = null, openStores, onStoreAdded }: Props) {
  const meta = store.metadata
  const strata = meta?.strata ?? null
  const shortcut = mode === 'shortcut'
  const categorical = useMemo(() => (meta?.obs_columns ?? []).filter((c) => c.dtype === 'categorical'), [meta])

  const [picked, setPicked] = useState<string[]>([])
  const atomic = shortcut ? (strata?.atomic?.axes ?? []) : picked
  const [coarse, setCoarse] = useState<string[][]>([])
  const [draft, setDraft] = useState<string[]>([])
  const [read, setRead] = useState<Read | null>(null)
  const [progress, setProgress] = useState<{ at: number; of: number } | null>(null)
  const [readError, setReadError] = useState<string | null>(null)
  const [newPath, setNewPath] = useState(() => defaultStrataPath(store.path))
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  const current = read && sameList(read.columns, atomic) ? read : null
  const nObs = meta?.n_obs ?? 0
  const nVars = meta?.n_vars ?? 0

  const count = async () => {
    const columns = [...picked]
    setReadError(null)
    setProgress({ at: 1, of: columns.length })
    try {
      const stores = await openStores()
      const coded: CategoricalCodes[] = []
      for (const [i, c] of columns.entries()) {
        setProgress({ at: i + 1, of: columns.length })
        coded.push(await stores.adata.obsCodes(c))
      }
      const r = countGroups(coded)
      setRead({ columns, keys: r.keys, nCells: r.nCells, total: r.total, missing: Object.fromEntries(columns.map((c, i) => [c, missingShare(coded[i])])) })
    } catch (e) {
      setReadError(errorText(e))
    } finally {
      setProgress(null)
    }
  }

  // Counts for each table, from the read columns (new) or the grouping table (shortcut).
  const atomicCount: GroupCount | null = shortcut
    ? counts && { groups: counts.stratumKeys.length, small: Array.from(counts.nCells).filter((n) => n < SMALL_GROUP).length }
    : (current?.total ?? null)
  const coarseCount = (t: string[]): GroupCount | null => {
    const idx = t.map((c) => atomic.indexOf(c))
    if (idx.some((i) => i < 0)) return null
    if (shortcut) return counts && countLabelSubset(counts.stratumKeys, counts.nCells, idx)
    return current && countSubset(current.keys, current.nCells, idx)
  }

  const plan: StrataPlan = { atomic, coarse, addCoarseOnly: shortcut }
  const counted = atomicCount != null
  const problems = planProblems(plan, {
    groups: atomicCount?.groups ?? null,
    missing: current?.missing ?? {},
    existingCoarse: strata?.coarse.map((c) => c.axes) ?? [],
  })
  const ready = counted && problems.length === 0

  const addTable = () => {
    setCoarse((prev) => [...prev, atomic.filter((c) => draft.includes(c))])
    setDraft([])
  }

  const add = async () => {
    setAdding(true)
    setAddError(null)
    // The copy starts with the selected store's links and default view (none to name while the stores load).
    const r = await addStore(dataset.slug, {
      datasource_id: store.datasource_id,
      path: newPath.trim(),
      label: 'with strata',
      ...(store.id ? { copy_from: store.id } : {}),
    })
    setAdding(false)
    if ('error' in r) setAddError(r.error)
    else onStoreAdded(r.data.id)
  }

  const exports = [
    { key: 'yaml', label: 'strata.yaml', children: <Copyable text={strataYaml(plan)} /> },
    {
      key: 'script',
      label: 'Script',
      children: (
        <Space orientation="vertical" size={4} style={{ width: '100%' }}>
          <Text type="secondary">{"Replace <bucket> with the datasource's bucket."}</Text>
          <Copyable text={buildScript({ plan, sourceUrl: `s3://<bucket>/${store.path}`, destUrl: `s3://<bucket>/${newPath.trim()}` })} />
        </Space>
      ),
    },
    ...(shortcut
      ? []
      : [
          {
            key: 'cirro',
            label: 'Cirro',
            children: (() => {
              const v = cirroValues(plan)
              return (
                <Space orientation="vertical" size={4} style={{ width: '100%' }}>
                  <Text type="secondary">For when this dataset is next converted from its h5ad.</Text>
                  <Copyable text={`atomic_axes: ${v.atomic_axes}\ncoarse: ${v.coarse}\nmax_atomic_cardinality: ${v.max_atomic_cardinality}`} />
                </Space>
              )
            })(),
          },
        ]),
  ]

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      {shortcut ? (
        <Text type="secondary">
          Grouping table: {atomic.join(' · ')}. A shortcut table sums its groups, so the raw data is not read again.
        </Text>
      ) : (
        <Space orientation="vertical" size={4} style={{ width: '100%' }}>
          <Text strong>Grouping columns</Text>
          <Select
            mode="multiple"
            aria-label="Grouping columns"
            style={{ width: '100%' }}
            value={picked}
            onChange={(v: string[]) => {
              setPicked(v)
              setCoarse((prev) => prev.filter((t) => t.every((c) => v.includes(c))))
            }}
            options={categorical.map((c) => ({ value: c.name, label: `${c.name} (${plural(c.cardinality ?? c.values?.length ?? 0, 'value')})` }))}
          />
        </Space>
      )}

      <Space orientation="vertical" size={4} style={{ width: '100%' }}>
        <Text strong>Shortcut tables</Text>
        {strata && strata.coarse.length > 0 && (
          <Text type="secondary">Already built: {strata.coarse.map((c) => c.axes.join(' · ')).join('; ')}</Text>
        )}
        {coarse.map((t, i) => (
          <Tag key={t.join('|')} closable onClose={() => setCoarse((prev) => prev.filter((_, j) => j !== i))}>
            {t.join(' · ')}
          </Tag>
        ))}
        <Space.Compact style={{ width: '100%', maxWidth: 520 }}>
          <Select
            mode="multiple"
            aria-label="Shortcut table columns"
            style={{ width: '100%' }}
            placeholder="Columns for a shortcut table"
            value={draft}
            onChange={setDraft}
            options={atomic.map((c) => ({ value: c, label: c }))}
          />
          <Button disabled={draft.length === 0} onClick={addTable}>
            Add shortcut table
          </Button>
        </Space.Compact>
      </Space>

      {!shortcut && (
        <Space>
          <Button onClick={() => void count()} disabled={picked.length === 0} loading={progress != null}>
            Count groups
          </Button>
          <Text type="secondary">
            {progress ? `Reading column ${progress.at} of ${progress.of}` : picked.length ? `Reads ${readSize(nObs, picked.length, 0)}` : ''}
          </Text>
        </Space>
      )}
      {readError && <Alert type="error" showIcon title="Could not read the columns" description={readError} />}
      {shortcut && !counts && <Text type="secondary">Loading the grouping table…</Text>}

      {counted && (
        <Descriptions
          size="small"
          column={1}
          items={[
            {
              key: 'atomic',
              label: 'Grouping table',
              children: (
                <Space size={12}>
                  <Count c={atomicCount} />
                  <Text type="secondary">{formatBytes(tableBytes(atomicCount.groups, nVars))}</Text>
                </Space>
              ),
            },
            ...coarse.map((t) => {
              const c = coarseCount(t)
              return {
                key: t.join('|'),
                label: `Shortcut table · ${t.join(' · ')}`,
                children: c ? (
                  <Space size={12}>
                    <Count c={c} />
                    <Text type="secondary">{formatBytes(tableBytes(c.groups, nVars))}</Text>
                  </Space>
                ) : (
                  '—'
                ),
              }
            }),
          ]}
        />
      )}
      {counted && <Text>Build memory: about {formatBytes(
            buildMemoryBytes({
              atomic: atomicCount.groups,
              coarse: coarse.map((t) => coarseCount(t)?.groups ?? 0),
              nVars,
              nObs,
              nAxes: atomic.length,
              addCoarseOnly: shortcut,
            }),
          )}</Text>}

      {counted && problems.length > 0 && (
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {problems.map((p) => (
            <li key={p}>
              <Text type="danger">{p}</Text>
            </li>
          ))}
        </ul>
      )}

      <Space orientation="vertical" size={4} style={{ width: '100%', maxWidth: 520 }}>
        <label htmlFor="strata-new-path">
          <Text strong>New store path</Text>
        </label>
        <Input id="strata-new-path" value={newPath} onChange={(e) => setNewPath(e.target.value)} />
        <Text type="secondary">The build goes into a copy at this path; the current store is not changed.</Text>
      </Space>

      {ready ? <Tabs size="small" items={exports} /> : <Text type="secondary">Count groups and fix any problems to see the build files.</Text>}

      <Space>
        <Button type="primary" disabled={!ready || !newPath.trim()} loading={adding} onClick={() => void add()}>
          Add as store
        </Button>
        <Text type="secondary">After the upload finishes.</Text>
      </Space>
      {addError && <Alert type="error" showIcon title={addError} />}
    </Space>
  )
}
