import { useMemo, useRef, useState } from 'react'
import { Select, Tag } from 'antd'

export interface PickedGene {
  /** Position in the dataset's gene list. */
  index: number
  /** Gene ID (var index). */
  id: string
  /** Display symbol. */
  label: string
}

interface Props {
  /** Gene IDs and symbols; called once, on first use. */
  loadGenes: () => Promise<{ names: string[]; symbols: string[] }>
  value: PickedGene | null
  onChange: (gene: PickedGene | null) => void
  loading?: boolean
}

const MAX_SUGGESTIONS = 50

/**
 * Type-ahead gene picker, behaving like the viewer's "Search gene...": up to
 * 50 genes whose symbol or ID contains the typed text; picking one applies it
 * at once; the chosen gene shows as a tag that clears it.
 */
export default function GeneSearch({ loadGenes, value, onChange, loading }: Props) {
  const [genes, setGenes] = useState<{ names: string[]; symbols: string[] } | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const started = useRef(false)

  const ensureLoaded = () => {
    if (started.current) return
    started.current = true
    loadGenes().then((g) => {
      setGenes(g)
      setListError(null)
    }, (e: unknown) => {
      started.current = false
      setListError(e instanceof Error ? e.message : String(e))
    })
  }

  const matches = useMemo(() => {
    if (!genes || !text) return []
    const q = text.toLowerCase()
    const out: PickedGene[] = []
    for (let i = 0; i < genes.names.length && out.length < MAX_SUGGESTIONS; i++) {
      const id = genes.names[i]
      const label = genes.symbols[i] ?? id
      if (label.toLowerCase().includes(q) || id.toLowerCase().includes(q)) out.push({ index: i, id, label })
    }
    return out
  }, [genes, text])

  return (
    <Select
      mode="multiple"
      showSearch
      allowClear
      size="small"
      aria-label="Gene"
      suffixIcon={null}
      placeholder={listError ? `Gene list failed: ${listError}` : 'Search gene...'}
      style={{ width: 200 }}
      // Only the lookup after a pick shows a spinner: toggling it while the list
      // loads re-renders the input and drops keys typed in the meantime.
      loading={loading}
      value={value ? [value.id] : []}
      searchValue={text}
      onFocus={ensureLoaded}
      onSearch={(t) => {
        ensureLoaded()
        setText(t)
      }}
      // Open whenever something is typed: forcing it shut while the list loads
      // (or nothing matches) makes the select reset the typed text.
      open={text.length > 0}
      notFoundContent={listError ? `Gene list failed: ${listError}` : genes ? 'No matching genes' : 'Loading genes…'}
      filterOption={false}
      options={matches.map((g) => ({ value: g.id, label: g.label }))}
      onChange={(ids: string[]) => {
        setText('')
        const added = ids.find((id) => id !== value?.id)
        if (added) onChange(matches.find((g) => g.id === added) ?? null)
        else if (ids.length === 0) onChange(null)
      }}
      tagRender={({ closable, onClose }) => (
        <Tag color="blue" closable={closable} onClose={onClose} style={{ marginRight: 4, fontSize: 11 }}>
          {value?.label}
        </Tag>
      )}
    />
  )
}
