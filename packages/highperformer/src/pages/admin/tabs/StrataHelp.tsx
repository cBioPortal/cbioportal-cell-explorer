import { useMemo, useState, type ReactNode } from 'react'
import { Alert, Button, Modal, Space, Table, Tabs, Tag, Typography, theme } from 'antd'
import { InfoCircleOutlined } from '@ant-design/icons'
import { plural } from '../statusIcons'
import { groupRows } from '../strataTree'
import { SAMPLE_CELLS, sampleReadSize, type RawSample } from '../rawSample'
import type { AdminDataset } from '../types'

const { Text, Paragraph, Title } = Typography

/** A small fixed table: first row is the header; `group` names the grouping columns to tint. */
function Grid({ rows, caption, group }: { rows: (string | number)[][]; caption: string; group: string[] }) {
  const { token } = theme.useToken()
  const [head, ...body] = rows
  const tint = (h: string | number) => (group.includes(String(h)) ? { style: { background: token.colorPrimaryBg } } : {})
  return (
    <div>
      <Text type="secondary" style={{ fontSize: 12 }}>{caption}</Text>
      <Table
        size="small"
        pagination={false}
        rowKey={(r) => String(r.key)}
        dataSource={body.map((r, i) => ({ key: i, ...Object.fromEntries(r.map((v, j) => [j, v])) }))}
        columns={head.map((h, j) => ({
          title: h,
          dataIndex: String(j),
          align: body.every((r) => !Number.isNaN(Number(r[j]))) ? 'right' : 'left',
          onHeaderCell: () => tint(h),
          onCell: () => tint(h),
          render: (v: string | number) => (typeof v === 'number' ? v.toLocaleString() : v),
        }))}
      />
    </div>
  )
}

function List({ items }: { items: string[] }) {
  return (
    <ul style={{ margin: 0, paddingLeft: 20 }}>
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  )
}

interface AnswerRow {
  q: string
  raw: string
  strata: string
  /** How many rows each method looks at. */
  rawReads?: string
  strataReads?: string
}

function Answer({ text, reads }: { text: string; reads?: string }) {
  return (
    <>
      <div>{text}</div>
      {reads && <Text type="secondary" style={{ fontSize: 12 }}>{`Rows read: ${reads}`}</Text>}
    </>
  )
}

/** Round to 2 significant figures, for "about N× fewer". */
const roughly = (x: number) => {
  const p = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1)
  return Math.round(x / p) * p
}

interface ExampleSide {
  caption: string
  rows: (string | number)[][]
  /** Replaces the table built from `rows` (e.g. while loading, or a size summary). */
  content?: ReactNode
  testId?: string
}

interface ExampleProps {
  /** The grouping columns, tinted in both tables. */
  group: string[]
  /** How the strata table is made, one step per item. */
  steps: string[]
  raw: ExampleSide
  summary: ExampleSide
  /** One row per question; null while the data behind them loads. */
  answers: AnswerRow[] | null
  /** Lines under the answers table. */
  notes: string[]
  /** Shown instead of the answers while they can't be filled in. */
  pendingText?: string
  /** Full-width content under the raw-data table. */
  below?: ReactNode
  /** Put the two tables one above the other (for wide, real tables). */
  stacked?: boolean
  cantTitle: string
  cant: string[]
}

const twoCols = { display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' } as const
const col = { flex: '1 1 300px', minWidth: 0 } as const

function SectionTitle({ children }: { children: string }) {
  return <Title level={5} style={{ marginTop: 16, marginBottom: 8 }}>{children}</Title>
}

/** Two tables side by side, then an answers section (one column per table), then what the summary can't answer. */
function Example({ group, steps, raw, summary, answers, notes, pendingText, below, stacked, cantTitle, cant }: ExampleProps) {
  return (
    <>
      <SectionTitle>How the strata table is made</SectionTitle>
      <ol data-testid="help-steps" style={{ margin: '0 0 12px', paddingLeft: 20 }}>
        {steps.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
      {stacked ? (
        <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
          <div data-testid={raw.testId}>
            {raw.content ?? <Grid caption={raw.caption} rows={raw.rows} group={group} />}
            {below}
          </div>
          <div data-testid={summary.testId}>
            {summary.content ?? <Grid caption={summary.caption} rows={summary.rows} group={group} />}
          </div>
        </Space>
      ) : (
        <div style={twoCols}>
          {[raw, summary].map((side) => (
            <div key={side.caption} data-testid={side.testId} style={col}>
              {side.content ?? <Grid caption={side.caption} rows={side.rows} group={group} />}
            </div>
          ))}
        </div>
      )}
      <SectionTitle>Example questions</SectionTitle>
      <div data-testid="help-answers">
        {answers ? (
          <Table<AnswerRow>
            size="small"
            pagination={false}
            rowKey="q"
            dataSource={answers}
            columns={[
              { title: 'Question', dataIndex: 'q', width: '28%', render: (t: string) => <Text strong>{t}</Text> },
              { title: 'From the raw data', dataIndex: 'raw', render: (t: string, r) => <Answer text={t} reads={r.rawReads} /> },
              { title: 'From the strata table', dataIndex: 'strata', render: (t: string, r) => <Answer text={t} reads={r.strataReads} /> },
            ]}
          />
        ) : (
          <Text type="secondary">{pendingText ?? LOADING}</Text>
        )}
        {notes.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <List items={notes} />
          </div>
        )}
      </div>
      <SectionTitle>{cantTitle}</SectionTitle>
      <div data-testid="help-cant">
        <List items={cant} />
      </div>
    </>
  )
}

function Students({ scale }: { scale: string | null }) {
  return (
    <>
      <Paragraph>
        A teacher has test scores for 6 students (the raw data). Instead of going through every score for each
        question, they keep a strata table: a summary with one row for each combination of the columns they chose.
      </Paragraph>
      <Example
        group={['Gender', 'Class']}
        steps={[
          'Choose the grouping columns: Gender and Class (tinted). Seat is not chosen.',
          'Make one row for every combination: girl · A, boy · A, girl · B, boy · B. 2 genders × 2 classes = 4 combinations, so 4 rows.',
          'For each row, count the students and add up their scores.',
        ]}
        raw={{
          caption: 'Raw data (test scores)',
          rows: [
            ['Student', 'Gender', 'Class', 'Seat', 'Score'],
            ['Ann', 'girl', 'A', 'window', 90],
            ['Bea', 'girl', 'A', 'door', 70],
            ['Cal', 'boy', 'A', 'window', 60],
            ['Dan', 'boy', 'B', 'door', 80],
            ['Eve', 'girl', 'B', 'window', 100],
            ['Fin', 'boy', 'B', 'door', 40],
          ],
        }}
        summary={{
          caption: 'Strata table: one row per combination',
          rows: [
            ['Gender', 'Class', 'Students', 'Total score'],
            ['girl', 'A', 2, 160],
            ['boy', 'A', 1, 60],
            ['girl', 'B', 1, 100],
            ['boy', 'B', 2, 120],
          ],
        }}
        answers={[
          {
            q: 'What is the girls’ average score?',
            raw: 'Find Ann, Bea and Eve: (90 + 70 + 100) ÷ 3 = 86.7',
            strata: 'Add the 2 girl rows: 3 students, 160 + 100 = 260 points, so 260 ÷ 3 = 86.7',
            rawReads: '6 rows',
            strataReads: '4 rows',
          },
          {
            q: 'What is class B’s average score?',
            raw: 'Find Dan, Eve and Fin: (80 + 100 + 40) ÷ 3 = 73.3',
            strata: 'Add the 2 class B rows: 3 students, 100 + 120 = 220 points, so 220 ÷ 3 = 73.3',
            rawReads: '6 rows',
            strataReads: '4 rows',
          },
        ]}
        notes={[
          `Here it’s 6 rows vs 4. The saving grows with the data: ${scale ?? 'a real dataset can be hundreds of thousands of cells vs a few hundred rows'}.`,
          'The raw data can answer any question, even window seats: (90 + 60 + 100) ÷ 3 = 83.3. But each one means going through every student again.',
          'A shortcut table is the strata table already added up further, e.g. “girls: 3 students, 260 points”, so there is nothing left to add.',
        ]}
        cantTitle="Can’t be answered from the strata table"
        cant={[
          'Do students by the window do better? Seat wasn’t a grouping column.',
          'The girls’ middle score (90)? Only the total, 260, was kept.',
        ]}
      />
    </>
  )
}

function Cells() {
  return (
    <>
      <Paragraph>
        The same idea with 6 cells. Each cell’s type and patient come from the cell metadata; its CD3E value comes from
        the expression matrix (log-normalized).
      </Paragraph>
      <Example
        group={['Type', 'Patient']}
        steps={[
          'Choose the grouping columns: Type and Patient (tinted).',
          'Make one row for every combination that has cells: T cell · p1, T cell · p2, B cell · p1, B cell · p2. 2 types × 2 patients = 4 combinations, so 4 rows. A combination with no cells gets no row.',
          'For each row, count the cells and, for every gene, store the sum, the sum of squares and how many cells are above 0.',
        ]}
        raw={{
          caption: 'Raw data (expression matrix)',
          rows: [
            ['Cell', 'Type', 'Patient', 'CD3E'],
            ['c1', 'T cell', 'p1', '2.0'],
            ['c2', 'T cell', 'p1', '3.0'],
            ['c3', 'T cell', 'p2', '0'],
            ['c4', 'B cell', 'p1', '0.5'],
            ['c5', 'B cell', 'p2', '0'],
            ['c6', 'B cell', 'p2', '1.0'],
          ],
        }}
        summary={{
          caption: 'Strata table: one row per combination',
          rows: [
            ['Type', 'Patient', 'Cells', 'Sum', 'Sum of squares', '> 0'],
            ['T cell', 'p1', 2, '5.0', '13.0', 2],
            ['T cell', 'p2', 1, '0', '0', 0],
            ['B cell', 'p1', 1, '0.5', '0.25', 1],
            ['B cell', 'p2', 2, '1.0', '1.0', 1],
          ],
        }}
        answers={[
          {
            q: 'What is the average CD3E expression in T cells?',
            raw: 'Read c1, c2 and c3: (2.0 + 3.0 + 0) ÷ 3 = 1.67',
            strata: 'Add the 2 T cell rows: 3 cells, sum 5.0, so 5.0 ÷ 3 = 1.67. 2 of 3 cells (67%) express it.',
            rawReads: '6 cells',
            strataReads: '4 rows',
          },
          {
            q: 'What is the average CD3E expression in B cells?',
            raw: 'Read c4, c5 and c6: (0.5 + 0 + 1.0) ÷ 3 = 0.5',
            strata: 'Add the 2 B cell rows: 3 cells, sum 1.5, so 1.5 ÷ 3 = 0.5',
            rawReads: '6 cells',
            strataReads: '4 rows',
          },
          {
            q: 'How spread out are the T cell values?',
            raw: 'Work it out from 2.0, 3.0 and 0: 1.56',
            strata: 'Use the sum of squares: 13 ÷ 3 − 1.67² = 1.56',
            rawReads: '6 cells',
            strataReads: '4 rows',
          },
          {
            q: 'What is the average CD3E expression in patient p1?',
            raw: 'Read c1, c2 and c4: (2.0 + 3.0 + 0.5) ÷ 3 = 1.83',
            strata: 'Add the 2 p1 rows: 3 cells, sum 5.5, so 5.5 ÷ 3 = 1.83',
            rawReads: '6 cells',
            strataReads: '4 rows',
          },
        ]}
        notes={[
          'CD3E is higher in T cells, so it marks T cells. The spread tells chat whether a difference like this is real or noise.',
          'The raw data can answer any question, even the lassoed cells c1 and c4: (2.0 + 0.5) ÷ 2 = 1.25. But each one reads every cell, for every gene asked about.',
        ]}
        cantTitle="Can’t be answered from the strata table"
        cant={[
          'Lassoed cells c1 and c4: each was summed in with other cells, so its own value is gone.',
          'Before vs after chemotherapy: treatment wasn’t a grouping column.',
          'The median CD3E in T cells: only totals were kept.',
        ]}
      />
    </>
  )
}

/** The grouping table's labels and cell counts, as loaded by the Strata tab. */
export interface GroupCounts {
  stratumKeys: string[][]
  nCells: ArrayLike<number>
}

const LOADING = 'Loading the grouping table…'
const SHOWN_ROWS = 5
const NAMED_OTHERS = 3

export type SampleState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; sample: RawSample }
  | { status: 'error'; message: string }

const fmt = (v: number) => (v === 0 ? '0' : v.toFixed(2))

function SampleTable({ sample, axes, nObs, nVars }: { sample: RawSample; axes: string[]; nObs: string; nVars: string }) {
  return (
    <div data-testid="help-raw-sample" style={{ marginTop: 12 }}>
      <Grid
        caption={`Raw data sample: ${sample.cells.length} of ${nObs} cells (each from a different combination), ${sample.genes.length} of ${nVars} genes`}
        group={axes}
        rows={[
          ['Cell', ...axes, ...sample.genes],
          ...sample.cells.map((c, i) => [`#${(c + 1).toLocaleString()}`, ...sample.groups[i], ...sample.values[i].map(fmt)]),
        ]}
      />
    </div>
  )
}

function ThisDataset({
  dataset,
  counts,
  countsError,
  sampleState,
  onLoadSample,
}: {
  dataset: AdminDataset
  counts: GroupCounts | null
  countsError: string | null
  sampleState: SampleState
  onLoadSample?: () => void
}) {
  const md = dataset.metadata
  const strata = md?.strata
  const atomic = strata?.atomic ?? null
  const axes = atomic?.axes ?? []

  // Rows sorted biggest first, and the largest group of the first grouping column.
  const top = useMemo(() => {
    if (!counts || !axes.length) return null
    const order = Array.from(counts.stratumKeys.keys()).sort((a, b) => counts.nCells[b] - counts.nCells[a])
    const rows = order.slice(0, SHOWN_ROWS).map((i) => [...counts.stratumKeys[i], counts.nCells[i]])
    const g = groupRows(axes, counts.stratumKeys, counts.nCells, axes.slice(0, 1))[0]
    const biggest = g && { label: g.values[0], cells: g.cells, groups: g.groups }
    return { rows, biggest }
  }, [counts, axes])

  if (!strata || !atomic || !md) {
    return (
      <Paragraph>
        {strata && strata.coarse.length
          ? 'This dataset has only shortcut tables and no grouping table.'
          : 'This dataset has no strata tables, so every grouped question reads the raw data (the expression matrix), every cell each time.'}
      </Paragraph>
    )
  }

  const n = (v: number | null | undefined) => (v == null ? '?' : v.toLocaleString())
  const byName = new Map(md.obs_columns.map((c) => [c.name, c]))
  const cards = axes.map((a) => byName.get(a)?.cardinality ?? byName.get(a)?.values?.length ?? null)
  const others = md.obs_columns.filter((c) => !axes.includes(c.name))
  const otherCats = others.filter((c) => c.dtype === 'categorical').map((c) => c.name)
  const possible = cards.every((c) => c != null) ? (cards as number[]).reduce((a, b) => a * b, 1) : null
  const genes = `${n(md.n_vars)} genes`
  const first = axes[0]
  const shortcutTable = strata.coarse.find((c) => c.axes.length === 1 && c.axes[0] === first)
  const shortcut = shortcutTable != null
  const shortcutRows = shortcutTable?.n_strata ?? null
  const ratio = md.n_obs != null && atomic.n_strata > 0 ? roughly(md.n_obs / atomic.n_strata) : null

  const steps = [
    `Choose the grouping columns: ${axes.map((a, i) => `${a} (${cards[i] == null ? '?' : plural(cards[i]!, 'value')})`).join(', ')}. ${plural(others.length, 'other cell column')} ${others.length === 1 ? 'was' : 'were'} not chosen.`,
    possible != null
      ? `Make one row for every combination that has cells: ${cards.join(' × ')} = ${possible.toLocaleString()} possible combinations, but only ${atomic.n_strata.toLocaleString()} have cells, so ${plural(atomic.n_strata, 'row')}.`
      : `Make one row for every combination that has cells: ${plural(atomic.n_strata, 'row')}.`,
    `For each row, count the cells and, for each of the ${genes}, store the sum, the sum of squares and how many cells are above 0.`,
  ]

  const b = top?.biggest
  const waiting = countsError && !counts ? `Could not load the grouping table: ${countsError}` : LOADING
  const q = b ? `What is the average expression of a gene where ${first} is ${b.label}?` : ''
  const shownOthers = otherCats.slice(0, NAMED_OTHERS)
  const more = otherCats.length - shownOthers.length

  return (
    <>
      {strata.coarse.length === 0 && (
        <Alert
          style={{ marginBottom: 12 }}
          type="info"
          showIcon
          title="This dataset has no shortcut tables, so chat doesn’t use its strata: every chat question reads the raw data. The examples below show what the strata table could answer."
        />
      )}
      <Paragraph>
        The same recipe on this dataset’s real data. The grouping table below shows its largest rows; the Groups section
        of the Strata tab shows them all.
      </Paragraph>
      <Example
        stacked
        group={axes}
        steps={steps}
        raw={{
          caption: 'Raw data (expression matrix + cell metadata)',
          rows: [],
          content: (
            <div>
              <Text type="secondary" style={{ fontSize: 12 }}>Raw data (expression matrix + cell metadata)</Text>
              <div style={{ margin: '6px 0' }}>
                <Text strong>{`${n(md.n_obs)} cells × ${genes}`}</Text>
              </div>
              <Space size={[4, 4]} wrap>
                {axes.map((a) => (
                  <Tag key={a} color="blue">{a}</Tag>
                ))}
                {shownOthers.map((a) => (
                  <Tag key={a}>{a}</Tag>
                ))}
                {others.length > shownOthers.length && <Text type="secondary">{`+ ${others.length - shownOthers.length} more`}</Text>}
              </Space>
              {onLoadSample && sampleState.status !== 'done' && (
                <div style={{ marginTop: 12 }}>
                  <Button size="small" loading={sampleState.status === 'loading'} onClick={onLoadSample}>
                    {`Show ${SAMPLE_CELLS} sample cells`}
                  </Button>
                  <div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {`Reads the grouping columns and 3 genes for every cell${md.n_obs != null ? ` (${sampleReadSize(md.n_obs, axes.length)})` : ''}.`}
                    </Text>
                  </div>
                  {sampleState.status === 'error' && (
                    <Alert style={{ marginTop: 8 }} type="error" showIcon title="Could not read sample cells" description={sampleState.message} />
                  )}
                </div>
              )}
            </div>
          ),
        }}
        summary={{
          caption: `Grouping table: largest ${plural(Math.min(SHOWN_ROWS, atomic.n_strata), 'row')} of ${atomic.n_strata.toLocaleString()}`,
          rows: top ? [[...axes, 'Cells'], ...top.rows] : [],
          testId: 'help-dataset-rows',
          content: top ? undefined : <Text type="secondary">{waiting}</Text>,
        }}
        answers={
          b
            ? [
                {
                  q,
                  raw: `Check every cell to find the ${b.cells.toLocaleString()} that match, then average them`,
                  strata: `Add up the ${plural(b.groups, 'row')}${shortcut ? `, or 1 row in the ${first} shortcut table` : ''}`,
                  rawReads: `${n(md.n_obs)} cells`,
                  strataReads: `${plural(atomic.n_strata, 'row')}${shortcutRows != null ? ` (${shortcutRows.toLocaleString()} with the ${first} shortcut table)` : ''}${ratio ? `, about ${ratio.toLocaleString()}× fewer` : ''}`,
                },
                {
                  q: 'Which genes mark that group?',
                  raw: `Read every cell, for each of the ${genes}`,
                  strata: 'The same row sums for every gene, compared with the other rows',
                  rawReads: `${n(md.n_obs)} cells × ${genes}`,
                  strataReads: `${plural(atomic.n_strata, 'row')} × ${genes}${ratio ? `, the same ${ratio.toLocaleString()}× fewer` : ''}`,
                },
              ]
            : null
        }
        notes={b ? ['The raw data can answer any question, but each one reads the cells again.'] : []}
        pendingText={waiting}
        below={
          sampleState.status === 'done' ? (
            <SampleTable sample={sampleState.sample} axes={axes} nObs={n(md.n_obs)} nVars={n(md.n_vars)} />
          ) : undefined
        }
        cantTitle="Can’t be answered from the strata table"
        cant={[
          ...(shownOthers.length
            ? [`Grouping by ${shownOthers.join(', ')}${more > 0 ? ` or ${plural(more, 'other column')}` : ''}: not grouping columns.`]
            : []),
          'Lasso or other hand-picked selections: each cell was summed into a row, so its own values are gone.',
          'Medians: only totals were kept.',
        ]}
      />
    </>
  )
}

/** ⓘ button opening a worked-example explainer of strata tables (fixed text plus this dataset's numbers). */
export default function StrataHelp({
  dataset,
  counts = null,
  countsError = null,
  loadSample,
}: {
  dataset: AdminDataset
  counts?: GroupCounts | null
  /** Why the grouping table's counts couldn't be read, if they couldn't. */
  countsError?: string | null
  /** Reads a few real cells on demand; omitted when there is no grouping table. */
  loadSample?: () => Promise<RawSample>
}) {
  const [open, setOpen] = useState(false)
  const md = dataset.metadata
  const atomicRows = md?.strata?.atomic?.n_strata
  const scale =
    md?.n_obs != null && atomicRows != null
      ? `this dataset is ${md.n_obs.toLocaleString()} cells vs ${plural(atomicRows, 'row')}`
      : null
  // Kept for the life of the page, so reopening the window or switching tabs doesn't read again.
  const [sampleState, setSampleState] = useState<SampleState>({ status: 'idle' })
  const onLoadSample = loadSample
    ? () => {
        setSampleState({ status: 'loading' })
        loadSample().then(
          (sample) => setSampleState({ status: 'done', sample }),
          (e: unknown) => setSampleState({ status: 'error', message: e instanceof Error ? e.message : String(e) }),
        )
      }
    : undefined
  return (
    <>
      <Button
        type="text"
        size="small"
        icon={<InfoCircleOutlined />}
        aria-label="How strata tables work"
        title="How strata tables work"
        onClick={() => setOpen(true)}
      />
      <Modal title="How strata tables work" open={open} onCancel={() => setOpen(false)} footer={null} width="min(1200px, 94vw)">
        <Tabs
          items={[
            { key: 'students', label: 'Simple example', children: <Students scale={scale} /> },
            { key: 'cells', label: 'Single-cell example', children: <Cells /> },
            {
              key: 'dataset',
              label: 'This dataset',
              children: (
                <ThisDataset
                  dataset={dataset}
                  counts={counts}
                  countsError={countsError}
                  sampleState={sampleState}
                  onLoadSample={onLoadSample}
                />
              ),
            },
          ]}
        />
        <Text type="secondary" style={{ fontSize: 12 }}>
          In the build pipeline (cell2zarr) the grouping table is called <Text code>atomic</Text> and shortcut tables are
          called <Text code>coarse</Text>.
        </Text>
      </Modal>
    </>
  )
}
