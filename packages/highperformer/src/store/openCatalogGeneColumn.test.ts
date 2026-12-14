import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AnnDataStore } from '@cbioportal-cell-explorer/zarrstore'

vi.mock('../pool/WorkerPool', () => ({
  WorkerPool: class MockPool {
    dispatch = vi.fn().mockResolvedValue({ type: 'colorBuffer', buffer: new Uint8Array(8), version: 1 })
    clearQueue = vi.fn()
    dispose() {}
  },
}))
vi.mock('../workers/universal.worker.ts?worker', () => ({ default: class MockWorker {} }))

const { default: useAppStore } = await import('./useAppStore')

function fakeAdata() {
  return {
    nObs: 2,
    nVar: 2,
    obsmKeys: () => ['X_umap'],
    obsm: vi.fn().mockResolvedValue({ data: new Float32Array([0, 0, 1, 1]), shape: [2, 2] }),
    obsColumns: vi.fn().mockResolvedValue(['cluster']),
    varNames: vi.fn().mockResolvedValue(['ENSG001', 'ENSG002']),
    varColumns: vi.fn().mockResolvedValue(['feature_name', 'gene_symbols']),
    varColumn: vi.fn().mockResolvedValue(['TP53', 'BRCA1']),
    setGeneSymbolColumn: vi.fn(),
  }
}

function catalogEntry(slug: string, gene_symbol_column: string | null | undefined) {
  return {
    slug,
    name: slug,
    description: null,
    is_public: true,
    url: `https://cdn/${slug}.zarr`,
    chat_enabled: false,
    metadata:
      gene_symbol_column === undefined
        ? null
        : {
            n_obs: 2,
            n_vars: 2,
            descriptors: {
              x_value_type: 'raw_counts',
              gene_symbol_column,
              gene_id_type: 'ensembl',
              gene_reference: 'unknown',
            },
          },
  }
}

describe('openCatalogDataset applies the dataset descriptors gene column', () => {
  beforeEach(() => {
    useAppStore.setState({ datasetUrl: null, adata: null, geneLabelColumn: null, geneLabelMap: null, loadingError: null as never })
  })

  async function open(entry: ReturnType<typeof catalogEntry>) {
    const adata = fakeAdata()
    vi.spyOn(AnnDataStore, 'open').mockResolvedValueOnce(adata as never)
    useAppStore.setState({ catalogDatasets: [entry] as never })
    await useAppStore.getState().openCatalogDataset(entry.slug)
    return adata
  }

  it('uses the recorded column for the store and for geneLabelColumn, and fills the label map', async () => {
    const adata = await open(catalogEntry('a', 'gene_symbols'))
    expect(adata.setGeneSymbolColumn).toHaveBeenCalledWith('gene_symbols')
    expect(useAppStore.getState().geneLabelColumn).toBe('gene_symbols')
    await vi.waitFor(() => expect(useAppStore.getState().geneLabelMap?.get('ENSG001')).toBe('TP53'))
    // The picker still lists var columns, and the late column fetch does not undo the choice.
    await vi.waitFor(() => expect(useAppStore.getState().varColumns).toEqual(['feature_name', 'gene_symbols']))
    expect(useAppStore.getState().geneLabelColumn).toBe('gene_symbols')
  })

  it('a null recorded column means the var index: no label column', async () => {
    const adata = await open(catalogEntry('b', null))
    expect(adata.setGeneSymbolColumn).toHaveBeenCalledWith(null)
    await vi.waitFor(() => expect(useAppStore.getState().varColumns).toEqual(['feature_name', 'gene_symbols']))
    expect(useAppStore.getState().geneLabelColumn).toBeNull()
  })

  it('a never-harvested dataset (no metadata) has no label column', async () => {
    const adata = await open(catalogEntry('c', undefined))
    expect(adata.setGeneSymbolColumn).toHaveBeenCalledWith(null)
    expect(useAppStore.getState().geneLabelColumn).toBeNull()
  })
})
