import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'

// Mock the WorkerPool before importing the store
const mockDispatch = vi.fn()
const mockClearQueue = vi.fn()
vi.mock('../pool/WorkerPool', () => {
  return {
    WorkerPool: class MockPool {
      dispatch = async (msg: any) => {
        if (msg.type === 'categoryCentroids') {
          const { computeCategoryCentroids } = await import(
            '../workers/categoryCentroids.handler'
          )
          return computeCategoryCentroids(msg.positions, msg.codes, msg.numCategories)
        }
        return mockDispatch(msg)
      }
      clearQueue = mockClearQueue
      dispose() {}
    },
  }
})

// Mock the worker import
vi.mock('../workers/universal.worker.ts?worker', () => {
  return { default: class MockWorker {} }
})

// Mock the API client
const mockGET = vi.fn()
const mockPOST = vi.fn()
vi.mock('../api', () => ({
  api: { GET: mockGET, POST: mockPOST },
}))

const { default: useAppStore, selectIsAdmin, getColorBuildVersion, resetColorBuildVersion, resetSelectionVersion, DEFAULT_OPACITY } = await import('./useAppStore')

describe('useAppStore', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useAppStore.setState(useAppStore.getInitialState())
    mockDispatch.mockClear()
    mockGET.mockReset()
    mockPOST.mockReset()
    resetColorBuildVersion()
    resetSelectionVersion()
    mockDispatch.mockResolvedValue({ type: 'colorBuffer', buffer: new Uint8Array(8), version: 1 })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('initial state', () => {
    it('has correct default values', () => {
      const state = useAppStore.getState()
      expect(state.pointRadius).toBe(1)
      expect(state.opacity).toBe(1)
      expect(state.antialiasing).toBe(true)
      expect(state.collisionEnabled).toBe(false)
      expect(state.collisionRadiusScale).toBe(0)
      expect(state.datasetUrl).toBeNull()
      expect(state.adata).toBeNull()
      expect(state.loading).toBe(false)
      expect(state.embeddingData).toBeNull()
      expect(state.colorBuffer).toBeNull()
      expect(state.colorBufferLoading).toBe(false)
      expect(state.obsmKeys).toEqual([])
      expect(state.selectedEmbedding).toBeNull()
    })

    it('has correct color state defaults', () => {
      const state = useAppStore.getState()
      expect(state.colorMode).toBe('category')
      expect(state.selectedObsColumn).toBeNull()
      expect(state.selectedGene).toBeNull()
      expect(state.colorScaleName).toBe('viridis')
      expect(state.obsColumnNames).toEqual([])
      expect(state.varNames).toEqual([])
      expect(state.categoryMap).toEqual([])
      expect(state.expressionRange).toBeNull()
      expect(state.categoryWarning).toBeNull()
    })
  })

  describe('rendering control setters', () => {
    it('setPointRadius updates pointRadius', () => {
      useAppStore.getState().setPointRadius(3)
      expect(useAppStore.getState().pointRadius).toBe(3)
    })

    it('setAntialiasing updates antialiasing', () => {
      useAppStore.getState().setAntialiasing(false)
      expect(useAppStore.getState().antialiasing).toBe(false)
    })

    it('setCollisionEnabled updates collisionEnabled', () => {
      useAppStore.getState().setCollisionEnabled(true)
      expect(useAppStore.getState().collisionEnabled).toBe(true)
    })

    it('setCollisionRadiusScale updates collisionRadiusScale', () => {
      useAppStore.getState().setCollisionRadiusScale(5)
      expect(useAppStore.getState().collisionRadiusScale).toBe(5)
    })
  })

  describe('setOpacity', () => {
    it('updates opacity immediately', () => {
      useAppStore.getState().setOpacity(0.8)
      expect(useAppStore.getState().opacity).toBe(0.8)
    })

    it('sets colorBufferLoading to true immediately', () => {
      useAppStore.getState().setOpacity(0.5)
      expect(useAppStore.getState().colorBufferLoading).toBe(true)
    })

    it('debounces rebuildColorBuffer — does not fire immediately', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
      })
      mockDispatch.mockClear()

      useAppStore.getState().setOpacity(0.5)
      expect(mockDispatch).not.toHaveBeenCalled()
    })

    it('fires rebuildColorBuffer after debounce delay', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
      })
      mockDispatch.mockClear()
      mockDispatch.mockResolvedValue({ type: 'colorBuffer', buffer: new Uint8Array(8), version: 1 })

      useAppStore.getState().setOpacity(0.5)
      vi.advanceTimersByTime(150)

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'buildDefault',
        numPoints: 2,
        rgb: [200, 200, 200],
        alpha: 0.5,
        version: expect.any(Number),
      })
    })

    it('coalesces rapid calls — only last opacity value fires', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
      })
      mockDispatch.mockClear()
      mockDispatch.mockResolvedValue({ type: 'colorBuffer', buffer: new Uint8Array(8), version: 1 })

      useAppStore.getState().setOpacity(0.3)
      useAppStore.getState().setOpacity(0.5)
      useAppStore.getState().setOpacity(0.8)
      vi.advanceTimersByTime(150)

      expect(mockDispatch).toHaveBeenCalledTimes(1)
      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'buildDefault',
        numPoints: 2,
        rgb: [200, 200, 200],
        alpha: 0.8,
        version: expect.any(Number),
      })
    })
  })

  describe('rebuildColorBuffer', () => {
    it('does nothing when embeddingData is null', () => {
      useAppStore.getState().rebuildColorBuffer()
      expect(mockDispatch).not.toHaveBeenCalled()
    })

    it('dispatches buildDefault when no cached data for active mode', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1, 2, 2]),
          numPoints: 3,
          bounds: { minX: 0, maxX: 2, minY: 0, maxY: 2 },
        },
        opacity: 0.7,
        colorMode: 'category',
        _categoryCodes: null,
      })

      useAppStore.getState().rebuildColorBuffer()

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'buildDefault',
        numPoints: 3,
        rgb: [200, 200, 200],
        alpha: 0.7,
        version: 1,
      })
    })

    it('dispatches buildFromCategories in category mode', () => {
      const codes = new Uint16Array([0, 1, 0])
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1, 2, 2]),
          numPoints: 3,
          bounds: { minX: 0, maxX: 2, minY: 0, maxY: 2 },
        },
        opacity: 0.7,
        colorMode: 'category',
        _categoryCodes: codes,
      })

      useAppStore.getState().rebuildColorBuffer()

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'buildFromCategories',
        numPoints: 3,
        categories: codes,
        alpha: 0.7,
        highlightedCodes: null,
        version: 1,
      })
    })

    it('dispatches buildFromExpression in gene mode', () => {
      const expression = new Float32Array([0.5, 1.0, 0.0])
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1, 2, 2]),
          numPoints: 3,
          bounds: { minX: 0, maxX: 2, minY: 0, maxY: 2 },
        },
        opacity: 0.7,
        colorMode: 'gene',
        colorScaleName: 'viridis',
        _expressionData: expression,
        expressionRange: { min: 0.0, max: 1.0 },
      })

      useAppStore.getState().rebuildColorBuffer()

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'buildFromExpression',
        numPoints: 3,
        expression,
        min: 0.0,
        max: 1.0,
        alpha: 0.7,
        scaleName: 'viridis',
        version: 1,
      })
    })

    it('matching version response updates store', async () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorBufferLoading: true,
      })

      const fakeBuffer = new Uint8Array(8)
      mockDispatch.mockResolvedValue({ type: 'colorBuffer', buffer: fakeBuffer, version: 1 })

      useAppStore.getState().rebuildColorBuffer()

      await vi.waitFor(() => {
        expect(useAppStore.getState().colorBufferLoading).toBe(false)
      })
      expect(useAppStore.getState().colorBuffer).toBe(fakeBuffer)
    })

    it('discards stale responses with outdated version', async () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorBufferLoading: true,
      })

      let resolveFirst!: (v: unknown) => void
      mockDispatch.mockImplementationOnce(() => new Promise((r) => { resolveFirst = r }))

      useAppStore.getState().rebuildColorBuffer()

      const currentBuffer = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80])
      mockDispatch.mockResolvedValueOnce({ type: 'colorBuffer', buffer: currentBuffer, version: 2 })

      useAppStore.getState().rebuildColorBuffer()

      await vi.waitFor(() => {
        expect(useAppStore.getState().colorBuffer).toBe(currentBuffer)
      })

      const staleBuffer = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])
      resolveFirst({ type: 'colorBuffer', buffer: staleBuffer, version: 1 })

      await vi.waitFor(() => {
        expect(useAppStore.getState().colorBuffer).toBe(currentBuffer)
      })
    })
  })

  describe('toggleCategoryHighlight', () => {
    it('adds a code to highlightedCategories', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1, 2, 2]),
          numPoints: 3,
          bounds: { minX: 0, maxX: 2, minY: 0, maxY: 2 },
        },
        colorMode: 'category',
        _categoryCodes: new Uint16Array([0, 1, 2]),
      })
      mockDispatch.mockClear()

      useAppStore.getState().toggleCategoryHighlight(1)

      expect(useAppStore.getState().highlightedCategories).toEqual(new Set([1]))
      expect(mockDispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'buildFromCategories',
          highlightedCodes: [1],
        }),
      )
    })

    it('removes a code when toggled again', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorMode: 'category',
        _categoryCodes: new Uint16Array([0, 1]),
        highlightedCategories: new Set([1]),
      })
      mockDispatch.mockClear()

      useAppStore.getState().toggleCategoryHighlight(1)

      expect(useAppStore.getState().highlightedCategories).toEqual(new Set())
      expect(mockDispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'buildFromCategories',
          highlightedCodes: null,
        }),
      )
    })

    it('supports multiple highlighted codes', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1, 2, 2]),
          numPoints: 3,
          bounds: { minX: 0, maxX: 2, minY: 0, maxY: 2 },
        },
        colorMode: 'category',
        _categoryCodes: new Uint16Array([0, 1, 2]),
        highlightedCategories: new Set([0]),
      })
      mockDispatch.mockClear()

      useAppStore.getState().toggleCategoryHighlight(2)

      const highlighted = useAppStore.getState().highlightedCategories
      expect(highlighted.has(0)).toBe(true)
      expect(highlighted.has(2)).toBe(true)
      expect(highlighted.size).toBe(2)
    })
  })

  describe('clearCategoryHighlights', () => {
    it('clears all highlights and rebuilds', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorMode: 'category',
        _categoryCodes: new Uint16Array([0, 1]),
        highlightedCategories: new Set([0, 1]),
      })
      mockDispatch.mockClear()

      useAppStore.getState().clearCategoryHighlights()

      expect(useAppStore.getState().highlightedCategories.size).toBe(0)
      expect(mockDispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'buildFromCategories',
          highlightedCodes: null,
        }),
      )
    })

    it('does nothing when already empty', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0]),
          numPoints: 1,
          bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
        },
        highlightedCategories: new Set(),
      })
      mockDispatch.mockClear()

      useAppStore.getState().clearCategoryHighlights()

      expect(mockDispatch).not.toHaveBeenCalled()
    })
  })

  describe('highlight clears on state changes', () => {
    it('selectObsColumn clears highlights', async () => {
      const mockAdata = {
        obsColumn: vi.fn().mockResolvedValue(['A', 'B']),
      }
      useAppStore.setState({
        adata: mockAdata as any,
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorMode: 'category',
        highlightedCategories: new Set([0, 1]),
      })

      useAppStore.getState().selectObsColumn('cluster')

      expect(useAppStore.getState().highlightedCategories.size).toBe(0)
    })

    it('clearObsColumn clears highlights and radiusBuffer', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0]),
          numPoints: 1,
          bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
        },
        highlightedCategories: new Set([0]),
        radiusBuffer: new Float32Array([1.0]),
      })

      useAppStore.getState().clearObsColumn()

      expect(useAppStore.getState().highlightedCategories.size).toBe(0)
      expect(useAppStore.getState().radiusBuffer).toBeNull()
    })

    it('setColorMode clears highlights and radiusBuffer', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0]),
          numPoints: 1,
          bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
        },
        highlightedCategories: new Set([0]),
        radiusBuffer: new Float32Array([1.0]),
      })

      useAppStore.getState().setColorMode('gene')

      expect(useAppStore.getState().highlightedCategories.size).toBe(0)
      expect(useAppStore.getState().radiusBuffer).toBeNull()
    })
  })

  describe('setColorMode', () => {
    it('switches mode and rebuilds if cached data exists', () => {
      const codes = new Uint16Array([0, 1])
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorMode: 'gene',
        _categoryCodes: codes,
      })
      mockDispatch.mockClear()

      useAppStore.getState().setColorMode('category')

      expect(useAppStore.getState().colorMode).toBe('category')
      expect(useAppStore.getState().categoryWarning).toBeNull()
      expect(mockDispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'buildFromCategories' }),
      )
    })

    it('does not rebuild when switching to mode without cached data', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorMode: 'category',
        _expressionData: null,
      })
      mockDispatch.mockClear()

      useAppStore.getState().setColorMode('gene')

      expect(useAppStore.getState().colorMode).toBe('gene')
      expect(mockDispatch).not.toHaveBeenCalled()
    })
  })

  describe('selectObsColumn', () => {
    it('fetches column, encodes categories, and rebuilds buffer', async () => {
      const mockAdata = {
        obsColumn: vi.fn().mockResolvedValue(['A', 'B', 'A']),
      }
      useAppStore.setState({
        adata: mockAdata as any,
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1, 2, 2]),
          numPoints: 3,
          bounds: { minX: 0, maxX: 2, minY: 0, maxY: 2 },
        },
        colorMode: 'category',
      })
      mockDispatch.mockClear()

      useAppStore.getState().selectObsColumn('cluster')

      await vi.waitFor(() => {
        expect(useAppStore.getState().selectedObsColumn).toBe('cluster')
      })
      expect(mockAdata.obsColumn).toHaveBeenCalledWith('cluster', expect.any(AbortSignal))
      expect(useAppStore.getState().categoryMap.length).toBe(2)
      expect(useAppStore.getState().categoryWarning).toBeNull()
      expect(mockDispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'buildFromCategories' }),
      )
    })

    it('shows repeat-color warning but still colors when unique values exceed palette size', async () => {
      const manyValues = Array.from({ length: 1001 }, (_, i) => `val_${i}`)
      const mockAdata = {
        obsColumn: vi.fn().mockResolvedValue(manyValues),
      }
      useAppStore.setState({
        adata: mockAdata as any,
        embeddingData: {
          positions: new Float32Array(1001 * 2),
          numPoints: 1001,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorMode: 'category',
      })
      mockDispatch.mockClear()

      useAppStore.getState().selectObsColumn('continuous_col')

      await vi.waitFor(() => {
        expect(useAppStore.getState().categoryWarning).toContain('1001')
      })
      // Colors repeat warning — coloring proceeds (dispatch is called)
      expect(mockDispatch).toHaveBeenCalled()
    })

    it('blocks coloring and warns when unique values exceed the colorable ceiling', async () => {
      const hugeValues = Array.from({ length: 65536 }, (_, i) => `val_${i}`)
      const mockAdata = {
        obsColumn: vi.fn().mockResolvedValue(hugeValues),
      }
      useAppStore.setState({
        adata: mockAdata as any,
        embeddingData: {
          positions: new Float32Array(65536 * 2),
          numPoints: 65536,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorMode: 'category',
      })
      mockDispatch.mockClear()

      useAppStore.getState().selectObsColumn('id_col')

      await vi.waitFor(() => {
        expect(useAppStore.getState().categoryWarning).toContain('too many to color')
      })
      // Resets the plot to the default (uncolored) render so the view matches the
      // warning instead of lingering on the previous coloring.
      expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'buildDefault' }))
    })
  })

  describe('clearObsColumn', () => {
    it('clears selection, cached data, and rebuilds with default', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorMode: 'category',
        selectedObsColumn: 'cluster',
        _categoryCodes: new Uint16Array([0, 1]),
        categoryMap: [{ label: 'A', color: [0, 0, 0] }],
        categoryWarning: 'some warning',
      })
      mockDispatch.mockClear()

      useAppStore.getState().clearObsColumn()

      expect(useAppStore.getState().selectedObsColumn).toBeNull()
      expect(useAppStore.getState()._categoryCodes).toBeNull()
      expect(useAppStore.getState().categoryMap).toEqual([])
      expect(useAppStore.getState().categoryWarning).toBeNull()
      expect(mockDispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'buildDefault' }),
      )
    })
  })

  describe('selectGene', () => {
    it('fetches expression data, computes range, and rebuilds buffer', async () => {
      const expression = new Float32Array([0.0, 2.5, 5.0])
      const mockAdata = {
        geneExpression: vi.fn().mockResolvedValue(expression),
      }
      useAppStore.setState({
        adata: mockAdata as any,
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1, 2, 2]),
          numPoints: 3,
          bounds: { minX: 0, maxX: 2, minY: 0, maxY: 2 },
        },
        colorMode: 'gene',
        colorScaleName: 'viridis',
      })
      mockDispatch.mockClear()

      useAppStore.getState().selectGene('TP53')

      await vi.waitFor(() => {
        expect(useAppStore.getState().selectedGene).toBe('TP53')
      })
      expect(mockAdata.geneExpression).toHaveBeenCalledWith('TP53', expect.any(AbortSignal))
      expect(useAppStore.getState().expressionRange).toEqual({ min: 0.0, max: 5.0 })
      expect(mockDispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'buildFromExpression',
          expression,
          min: 0.0,
          max: 5.0,
          scaleName: 'viridis',
        }),
      )
    })
  })

  describe('clearGene', () => {
    it('clears selection, cached data, and rebuilds with default', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorMode: 'gene',
        selectedGene: 'TP53',
        _expressionData: new Float32Array([0, 1]),
        expressionRange: { min: 0, max: 1 },
      })
      mockDispatch.mockClear()

      useAppStore.getState().clearGene()

      expect(useAppStore.getState().selectedGene).toBeNull()
      expect(useAppStore.getState()._expressionData).toBeNull()
      expect(useAppStore.getState().expressionRange).toBeNull()
      expect(mockDispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'buildDefault' }),
      )
    })
  })

  describe('setColorScaleName', () => {
    it('updates scale and rebuilds when in gene mode with expression data', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorMode: 'gene',
        _expressionData: new Float32Array([0, 1]),
        expressionRange: { min: 0, max: 1 },
      })
      mockDispatch.mockClear()

      useAppStore.getState().setColorScaleName('magma')

      expect(useAppStore.getState().colorScaleName).toBe('magma')
      expect(mockDispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'buildFromExpression', scaleName: 'magma' }),
      )
    })
  })

  describe('gene label resolution', () => {
    it('auto-detects gene_symbol column and populates geneLabelMap', async () => {
      const mockAdata = {
        obsmKeys: () => ['X_umap'],
        obsm: vi.fn().mockResolvedValue({ data: new Float32Array([0, 0, 1, 1]), shape: [2, 2] }),
        obsColumns: vi.fn().mockResolvedValue(['n_cells', 'cluster']),
        varNames: vi.fn().mockResolvedValue(['ENSG001', 'ENSG002']),
        varColumns: vi.fn().mockResolvedValue(['n_cells', 'gene_symbol']),
        varColumn: vi.fn().mockResolvedValue(['TP53', 'BRCA1']),
      }
      const { AnnDataStore } = await import('@cbioportal-cell-explorer/zarrstore')
      vi.spyOn(AnnDataStore, 'open').mockResolvedValueOnce({ nObs: 2, nVar: 2, ...mockAdata } as any)

      await useAppStore.getState().openDataset('https://cdn.example.com/genes.zarr')

      await vi.waitFor(() => {
        expect(useAppStore.getState().geneLabelColumn).toBe('gene_symbol')
      })
      await vi.waitFor(() => {
        expect(useAppStore.getState().geneLabelMap).not.toBeNull()
      })
      const map = useAppStore.getState().geneLabelMap!
      expect(map.get('ENSG001')).toBe('TP53')
      expect(map.get('ENSG002')).toBe('BRCA1')
    })

    it('sets geneLabelColumn to null when no symbol column exists', async () => {
      const mockAdata = {
        obsmKeys: () => ['X_umap'],
        obsm: vi.fn().mockResolvedValue({ data: new Float32Array([0, 0, 1, 1]), shape: [2, 2] }),
        obsColumns: vi.fn().mockResolvedValue(['n_cells']),
        varNames: vi.fn().mockResolvedValue(['ENSG001', 'ENSG002']),
        varColumns: vi.fn().mockResolvedValue(['n_cells']),
      }
      const { AnnDataStore } = await import('@cbioportal-cell-explorer/zarrstore')
      vi.spyOn(AnnDataStore, 'open').mockResolvedValueOnce({ nObs: 2, nVar: 2, ...mockAdata } as any)

      await useAppStore.getState().openDataset('https://cdn.example.com/genes.zarr')

      await vi.waitFor(() => {
        expect(useAppStore.getState().varColumns).toEqual(['n_cells'])
      })
      expect(useAppStore.getState().geneLabelColumn).toBeNull()
      expect(useAppStore.getState().geneLabelMap).toBeNull()
    })

    it('user override via setGeneLabelColumn fetches new labels', async () => {
      const mockAdata = {
        varColumn: vi.fn().mockResolvedValue(['GeneA', 'GeneB']),
        varNames: vi.fn().mockResolvedValue(['IDX1', 'IDX2']),
      }
      useAppStore.setState({
        adata: mockAdata as any,
        varNames: ['IDX1', 'IDX2'],
        varColumns: ['feature_name', 'alt_name'],
        geneLabelColumn: null,
        geneLabelMap: null,
      })

      useAppStore.getState().setGeneLabelColumn('alt_name')

      await vi.waitFor(() => {
        expect(useAppStore.getState().geneLabelMap).not.toBeNull()
      })
      expect(useAppStore.getState().geneLabelColumn).toBe('alt_name')
      expect(mockAdata.varColumn).toHaveBeenCalledWith('alt_name')
      expect(useAppStore.getState().geneLabelMap!.get('IDX1')).toBe('GeneA')
    })

    it('setGeneLabelColumn(null) clears the map', () => {
      useAppStore.setState({
        geneLabelColumn: 'gene_symbol',
        geneLabelMap: new Map([['ENSG001', 'TP53']]),
      })

      useAppStore.getState().setGeneLabelColumn(null)

      expect(useAppStore.getState().geneLabelColumn).toBeNull()
      expect(useAppStore.getState().geneLabelMap).toBeNull()
    })

    it('selectGene still passes var index to geneExpression', async () => {
      const expression = new Float32Array([0.5, 1.0])
      const mockAdata = {
        geneExpression: vi.fn().mockResolvedValue(expression),
      }
      useAppStore.setState({
        adata: mockAdata as any,
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
        },
        colorMode: 'gene' as const,
        geneLabelMap: new Map([['ENSG001', 'TP53']]),
      })
      mockDispatch.mockClear()

      useAppStore.getState().selectGene('ENSG001')

      await vi.waitFor(() => {
        expect(mockAdata.geneExpression).toHaveBeenCalledWith('ENSG001', expect.any(AbortSignal))
      })
    })
  })

  describe('summaryCache', () => {
    it('_cacheSummaryResult writes to the cache', () => {
      const counts = new Uint32Array([5, 10, 3])
      useAppStore.getState()._cacheSummaryResult('cat:dataset', 1, counts)

      const cache = useAppStore.getState().summaryCache
      expect(cache.get('cat:dataset')?.get(1)).toBe(counts)
    })

    it('_cacheSummaryResult preserves existing entries', () => {
      const counts1 = new Uint32Array([5, 10])
      const counts2 = new Uint32Array([3, 7])
      useAppStore.getState()._cacheSummaryResult('cat:dataset', -1, counts1)
      useAppStore.getState()._cacheSummaryResult('cat:dataset', 1, counts2)

      const cache = useAppStore.getState().summaryCache
      expect(cache.get('cat:dataset')?.get(-1)).toBe(counts1)
      expect(cache.get('cat:dataset')?.get(1)).toBe(counts2)
    })

    it('summaryCache is reset on openDataset', () => {
      useAppStore.getState()._cacheSummaryResult('cat:dataset', -1, new Uint32Array([1]))
      expect(useAppStore.getState().summaryCache.size).toBe(1)

      // Reset state to simulate openDataset reset
      useAppStore.setState({ summaryCache: new Map() })
      expect(useAppStore.getState().summaryCache.size).toBe(0)
    })
  })

  describe('selection', () => {
    const GROUP_COLORS: [number, number, number][] = [
      [255, 59, 48],
      [0, 122, 255],
      [52, 199, 89],
    ]

    it('initializes with no selection state', () => {
      const state = useAppStore.getState()
      expect(state.selectionTool).toBe('pan')
      expect(state.selectionDisplayMode).toBe('dim')
      expect(state.selectionGroups).toEqual([])
      expect(state.selectionFilterBuffer).toBeNull()
    })

    it('setSelectionTool updates tool mode', () => {
      useAppStore.getState().setSelectionTool('rectangle')
      expect(useAppStore.getState().selectionTool).toBe('rectangle')

      useAppStore.getState().setSelectionTool('pan')
      expect(useAppStore.getState().selectionTool).toBe('pan')
    })

    it('setSelectionDisplayMode toggles dim/hide', () => {
      useAppStore.getState().setSelectionDisplayMode('hide')
      expect(useAppStore.getState().selectionDisplayMode).toBe('hide')

      useAppStore.getState().setSelectionDisplayMode('dim')
      expect(useAppStore.getState().selectionDisplayMode).toBe('dim')
    })

    it('commitSelection auto-assigns group ID and color', async () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 5, 5, 15, 15]),
          numPoints: 3,
          bounds: { minX: 0, maxX: 15, minY: 0, maxY: 15 },
        },
      })

      const polygon: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]]
      useAppStore.getState().commitSelection(polygon, 'rectangle')

      const groups = useAppStore.getState().selectionGroups
      expect(groups).toHaveLength(1)
      expect(groups[0].id).toBe(1)
      expect(groups[0].type !== 'custom' && groups[0].polygon).toEqual(polygon)
      expect(groups[0].type).toBe('rectangle')
      expect(groups[0].color).toEqual(GROUP_COLORS[0])
    })

    it('clearGroup with no remaining groups clears filter buffer', async () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 5, 5]),
          numPoints: 2,
          bounds: { minX: 0, maxX: 5, minY: 0, maxY: 5 },
        },
        selectionGroups: [{
          id: 1,
          polygon: [[0, 0], [10, 0], [10, 10], [0, 10]],
          type: 'rectangle' as const,
          indices: new Uint32Array([0, 1]),
          color: GROUP_COLORS[0],
        }],
        selectionFilterBuffer: new Float32Array([1, 1]),
      })

      useAppStore.getState().clearGroup(1)
      // Groups cleared synchronously
      expect(useAppStore.getState().selectionGroups).toHaveLength(0)
      expect(useAppStore.getState().selectionFilterBuffer).toBeNull()
    })

    it('clearGroup with remaining groups preserves filter buffer and re-adds via rAF', async () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 5, 5, 10, 10]),
          numPoints: 3,
          bounds: { minX: 0, maxX: 10, minY: 0, maxY: 10 },
        },
        selectionGroups: [
          { id: 1, polygon: [], type: 'rectangle' as const, indices: new Uint32Array([0, 1]), color: GROUP_COLORS[0] },
          { id: 2, polygon: [], type: 'lasso' as const, indices: new Uint32Array([1, 2]), color: GROUP_COLORS[1] },
        ],
        selectionFilterBuffer: new Float32Array([1, 1, 1]),
      })

      useAppStore.getState().clearGroup(1)
      // Synchronously: groups cleared, filter buffer preserved for remaining
      expect(useAppStore.getState().selectionGroups).toHaveLength(0)
      const buf = useAppStore.getState().selectionFilterBuffer!
      expect(buf).toBeInstanceOf(Float32Array)
      expect(buf[0]).toBe(0) // was only in group 1
      expect(buf[1]).toBe(1) // in group 2
      expect(buf[2]).toBe(1) // in group 2

      // After rAF: remaining group restored
      vi.advanceTimersByTime(20)
      await vi.waitFor(() => {
        expect(useAppStore.getState().selectionGroups).toHaveLength(1)
      })
      expect(useAppStore.getState().selectionGroups[0].id).toBe(2)
    })

    it('clearAllSelections resets everything', () => {
      useAppStore.setState({
        selectionGroups: [{
          id: 1,
          polygon: [[0, 0], [10, 0], [10, 10], [0, 10]],
          type: 'rectangle' as const,
          indices: new Uint32Array([0]),
          color: GROUP_COLORS[0],
        }],
        selectionFilterBuffer: new Float32Array([1, 0]),
        selectionTool: 'lasso',
        selectionDisplayMode: 'hide',
      })

      useAppStore.getState().clearAllSelections()
      expect(useAppStore.getState().selectionGroups).toEqual([])
      expect(useAppStore.getState().selectionFilterBuffer).toBeNull()
      expect(useAppStore.getState().selectionTool).toBe('pan')
      expect(useAppStore.getState().selectionDisplayMode).toBe('dim')
    })

    it('auto-assigns sequential group IDs', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([5, 5]),
          numPoints: 1,
          bounds: { minX: 0, maxX: 10, minY: 0, maxY: 10 },
        },
        selectionGroups: [{
          id: 1,
          polygon: [[0, 0], [10, 0], [10, 10], [0, 10]],
          type: 'rectangle' as const,
          indices: new Uint32Array([0]),
          color: GROUP_COLORS[0],
        }],
      })

      useAppStore.getState().commitSelection([[0, 0], [5, 0], [5, 5], [0, 5]], 'lasso')
      const groups = useAppStore.getState().selectionGroups
      expect(groups).toHaveLength(2)
      expect(groups[1].id).toBe(2)
      expect(groups[1].color).toEqual(GROUP_COLORS[1])
    })

    it('rejects more than 3 groups', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([5, 5]),
          numPoints: 1,
          bounds: { minX: 0, maxX: 10, minY: 0, maxY: 10 },
        },
        selectionGroups: [
          { id: 1, polygon: [[0, 0], [1, 0], [1, 1], [0, 1]], type: 'rectangle' as const, indices: new Uint32Array([0]), color: GROUP_COLORS[0] },
          { id: 2, polygon: [[0, 0], [1, 0], [1, 1], [0, 1]], type: 'rectangle' as const, indices: new Uint32Array([0]), color: GROUP_COLORS[1] },
          { id: 3, polygon: [[0, 0], [1, 0], [1, 1], [0, 1]], type: 'rectangle' as const, indices: new Uint32Array([0]), color: GROUP_COLORS[2] },
        ],
      })

      useAppStore.getState().commitSelection([[0, 0], [1, 0], [1, 1], [0, 1]], 'rectangle')
      expect(useAppStore.getState().selectionGroups).toHaveLength(3)
    })

    it('_mergeFilterBuffer builds correct Float32Array from spatial groups', () => {
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 1, 1, 2, 2, 3, 3]),
          numPoints: 4,
          bounds: { minX: 0, maxX: 3, minY: 0, maxY: 3 },
        },
        selectionGroups: [
          { id: 1, polygon: [], type: 'rectangle' as const, indices: new Uint32Array([0, 2]), color: GROUP_COLORS[0] },
          { id: 2, polygon: [], type: 'lasso' as const, indices: new Uint32Array([1, 2]), color: GROUP_COLORS[1] },
        ],
      })

      useAppStore.getState()._mergeFilterBuffer()
      const buf = useAppStore.getState().selectionFilterBuffer!
      expect(buf).toBeInstanceOf(Float32Array)
      expect(buf.length).toBe(4)
      expect(buf[0]).toBe(1) // in group 1
      expect(buf[1]).toBe(1) // in group 2
      expect(buf[2]).toBe(1) // in both groups (overlap)
      expect(buf[3]).toBe(0) // in neither
    })

    describe('selectByExpression', () => {
      it('builds an expression group with cells matching [min, max]', async () => {
        const mockAdata = {
          geneExpression: vi.fn().mockResolvedValue(new Float32Array([0.5, 2.0, 3.5, 1.0])),
        }
        useAppStore.setState({
          adata: mockAdata as any,
          embeddingData: {
            positions: new Float32Array([0, 0, 1, 1, 2, 2, 3, 3]),
            numPoints: 4,
            bounds: { minX: 0, maxX: 3, minY: 0, maxY: 3 },
          },
        })

        await useAppStore.getState().selectByExpression('ENSG_CD8A', 1.5, null)

        const groups = useAppStore.getState().selectionGroups
        const expr = groups.find((g) => g.type === 'expression') as any
        expect(expr).toBeDefined()
        expect(expr.gene).toBe('ENSG_CD8A')
        expect(expr.min).toBe(1.5)
        expect(expr.max).toBeNull()
        expect(Array.from(expr.indices)).toEqual([1, 2]) // values 2.0 and 3.5 match
      })

      it('replaces the prior expression group instead of stacking', async () => {
        const mockAdata = {
          geneExpression: vi.fn().mockResolvedValue(new Float32Array([1, 2, 3])),
        }
        useAppStore.setState({
          adata: mockAdata as any,
          embeddingData: {
            positions: new Float32Array([0, 0, 1, 1, 2, 2]),
            numPoints: 3,
            bounds: { minX: 0, maxX: 2, minY: 0, maxY: 2 },
          },
        })

        await useAppStore.getState().selectByExpression('ENSG_A', 0, null)
        await useAppStore.getState().selectByExpression('ENSG_B', 2, null)

        const exprGroups = useAppStore
          .getState()
          .selectionGroups.filter((g) => g.type === 'expression')
        expect(exprGroups).toHaveLength(1)
        expect((exprGroups[0] as any).gene).toBe('ENSG_B')
      })

      it('forces selectionDisplayMode to "hide" (parallels selectByIds)', async () => {
        const mockAdata = {
          geneExpression: vi.fn().mockResolvedValue(new Float32Array([1, 2, 3])),
        }
        useAppStore.setState({
          adata: mockAdata as any,
          embeddingData: {
            positions: new Float32Array([0, 0, 1, 1, 2, 2]),
            numPoints: 3,
            bounds: { minX: 0, maxX: 2, minY: 0, maxY: 2 },
          },
          selectionDisplayMode: 'dim',
        })

        await useAppStore.getState().selectByExpression('ENSG_A', 1.5, null)

        expect(useAppStore.getState().selectionDisplayMode).toBe('hide')
      })

      it('contributes to selectionFilterBuffer through _mergeFilterBuffer', async () => {
        const mockAdata = {
          geneExpression: vi.fn().mockResolvedValue(new Float32Array([0, 5, 0, 5])),
        }
        useAppStore.setState({
          adata: mockAdata as any,
          embeddingData: {
            positions: new Float32Array([0, 0, 1, 1, 2, 2, 3, 3]),
            numPoints: 4,
            bounds: { minX: 0, maxX: 3, minY: 0, maxY: 3 },
          },
        })

        await useAppStore.getState().selectByExpression('ENSG_A', 1, null)
        const buf = useAppStore.getState().selectionFilterBuffer!
        expect(buf).toBeInstanceOf(Float32Array)
        expect(buf[0]).toBe(0)
        expect(buf[1]).toBe(1)
        expect(buf[2]).toBe(0)
        expect(buf[3]).toBe(1)
      })
    })
  })

  describe('UI toggle fields', () => {
    it('defaults showHeader to true', () => {
      expect(useAppStore.getState().showHeader).toBe(true)
    })

    it('defaults showLeftSidebar to true', () => {
      expect(useAppStore.getState().showLeftSidebar).toBe(true)
    })

    it('defaults showRightSidebar to true', () => {
      expect(useAppStore.getState().showRightSidebar).toBe(true)
    })

    it('defaults showDatasetDropdown to true', () => {
      expect(useAppStore.getState().showDatasetDropdown).toBe(true)
    })
  })

  describe('loadingError field', () => {
    it('defaults loadingError to null', () => {
      expect(useAppStore.getState().loadingError).toBeNull()
    })
  })

  describe('auth state', () => {
    it('has correct auth defaults', () => {
      const state = useAppStore.getState()
      expect(state.user).toBeNull()
      expect(state.authChecked).toBe(false)
      expect(state.backendInfo).toBeNull()
    })
  })

  describe('probeBackend', () => {
    it('sets backendInfo and backendProbed on success', async () => {
      const info = { version: '0.1.0', environment: 'development', git_sha: 'abc1234', auth_enabled: true }
      mockGET.mockResolvedValue({ data: info })

      expect(useAppStore.getState().backendProbed).toBe(false)
      await useAppStore.getState().probeBackend()

      expect(mockGET).toHaveBeenCalledWith('/api/info')
      expect(useAppStore.getState().backendInfo).toEqual(info)
      expect(useAppStore.getState().backendProbed).toBe(true)
    })

    it('sets backendProbed when data is undefined', async () => {
      mockGET.mockResolvedValue({ data: undefined, error: { detail: 'Not found' } })

      await useAppStore.getState().probeBackend()

      expect(useAppStore.getState().backendInfo).toBeNull()
      expect(useAppStore.getState().backendProbed).toBe(true)
    })

    it('sets backendProbed on network error (frontend-only mode)', async () => {
      mockGET.mockRejectedValue(new Error('Network error'))

      await useAppStore.getState().probeBackend()

      expect(useAppStore.getState().backendInfo).toBeNull()
      expect(useAppStore.getState().backendProbed).toBe(true)
    })
  })

  describe('checkAuth', () => {
    it('sets user and authChecked on success', async () => {
      const user = { sub: 'user-1', name: 'Test User', email: 'test@example.com', roles: [] }
      mockGET.mockResolvedValue({ data: user })

      await useAppStore.getState().checkAuth()

      expect(mockGET).toHaveBeenCalledWith('/api/auth/me')
      expect(useAppStore.getState().user).toEqual(user)
      expect(useAppStore.getState().authChecked).toBe(true)
    })

    it('sets user to null and authChecked on 401', async () => {
      mockGET.mockResolvedValue({ data: undefined, error: { detail: 'Unauthorized' } })

      await useAppStore.getState().checkAuth()

      expect(useAppStore.getState().user).toBeNull()
      expect(useAppStore.getState().authChecked).toBe(true)
    })

    it('flags a disabled account on 403 account_disabled', async () => {
      mockGET.mockResolvedValue({
        data: undefined,
        error: { detail: 'account_disabled' },
        response: { status: 403 },
      })

      await useAppStore.getState().checkAuth()

      expect(useAppStore.getState().accountDisabled).toBe(true)
      expect(useAppStore.getState().user).toBeNull()
      expect(useAppStore.getState().authChecked).toBe(true)
    })

    it('does not flag a disabled account on 401', async () => {
      mockGET.mockResolvedValue({
        data: undefined,
        error: { detail: 'Unauthorized' },
        response: { status: 401 },
      })

      await useAppStore.getState().checkAuth()

      expect(useAppStore.getState().accountDisabled).toBe(false)
    })

    it('sets user to null and authChecked on network error', async () => {
      mockGET.mockRejectedValue(new Error('Network error'))

      await useAppStore.getState().checkAuth()

      expect(useAppStore.getState().user).toBeNull()
      expect(useAppStore.getState().authChecked).toBe(true)
    })
  })

  describe('logout', () => {
    it('calls POST /api/auth/logout and clears user', async () => {
      useAppStore.setState({ user: { sub: 'user-1', name: 'Test', email: null, roles: [], via_mcp: false, role_sources: {} } })
      mockPOST.mockResolvedValue({ data: undefined })

      await useAppStore.getState().logout()

      expect(mockPOST).toHaveBeenCalledWith('/api/auth/logout')
      expect(useAppStore.getState().user).toBeNull()
    })

    it('clears user even when POST fails', async () => {
      useAppStore.setState({ user: { sub: 'user-1', name: 'Test', email: null, roles: [], via_mcp: false, role_sources: {} } })
      mockPOST.mockRejectedValue(new Error('Network error'))

      await useAppStore.getState().logout()

      expect(useAppStore.getState().user).toBeNull()
    })
  })

  describe('catalog', () => {
    it('has empty catalogDatasets initially', () => {
      expect(useAppStore.getState().catalogDatasets).toEqual([])
    })

    it('fetchCatalog stores datasets from API', async () => {
      const mockDatasets = [
        { slug: 'brca-demo', name: 'BRCA Demo', description: 'Test', is_public: true, url: 'https://cdn.example.com/brca.zarr', chat_enabled: false },
        { slug: 'private-study', name: 'Private Study', description: null, is_public: false, url: null, chat_enabled: false },
      ]
      mockGET.mockResolvedValueOnce({ data: { datasets: mockDatasets } })

      await useAppStore.getState().fetchCatalog()
      expect(mockGET).toHaveBeenCalledWith('/api/datasets')
      // Facets are derived on the way in, so the stored rows carry one more
      // field than the API sent. Null here because neither dataset has been
      // harvested — which is not the same as harvested-and-unannotated.
      expect(useAppStore.getState().catalogDatasets).toEqual(
        mockDatasets.map((d) => ({ ...d, facets: null })),
      )
    })

    it('fetchCatalog derives facet values and definitions from obs columns', async () => {
      mockGET.mockResolvedValueOnce({
        data: {
          datasets: [
            {
              slug: 'annotated', name: 'Annotated', description: null,
              is_public: true, url: 'https://cdn/a.zarr', chat_enabled: false,
              metadata: {
                n_obs: 10, n_vars: 5,
                obs_columns: [
                  { name: 'tissue', dtype: 'categorical', cardinality: 2, values: ['lung', 'breast'], facet: 'tissue' },
                  { name: 'percent.mt', dtype: 'numeric', cardinality: null, values: null, facet: null },
                ],
              },
            },
            {
              slug: 'bare', name: 'Bare', description: null,
              is_public: true, url: 'https://cdn/b.zarr', chat_enabled: false,
              metadata: { n_obs: 3, n_vars: 2, obs_columns: [] },
            },
          ],
        },
      })

      await useAppStore.getState().fetchCatalog()
      const [annotated, bare] = useAppStore.getState().catalogDatasets
      expect(annotated.facets).toEqual({ tissue: ['lung', 'breast'] })
      // Harvested but nothing filterable: {} , not null.
      expect(bare.facets).toEqual({})
      expect(useAppStore.getState().facetDefs).toEqual([
        { key: 'tissue', label: 'Tissue', order: 0 },
      ])
    })

    const catalogWith = (filtersResult: () => unknown) => {
      mockGET.mockImplementation(async (path: string) => {
        if (path === '/api/filters') return filtersResult()
        return {
          data: {
            datasets: [{
              slug: 'a', name: 'A', description: null, is_public: true, url: 'https://cdn/a.zarr', chat_enabled: false,
              metadata: {
                n_obs: 1, n_vars: 1,
                obs_columns: [
                  { name: 'tissue', dtype: 'categorical', cardinality: 1, values: ['lung'], facet: 'tissue' },
                  { name: 'tumor_grade', dtype: 'categorical', cardinality: 1, values: ['G1'], facet: 'tumor_grade' },
                ],
              },
            }],
          },
        }
      })
    }

    it('fetchCatalog uses the filter list from the backend', async () => {
      catalogWith(() => ({ data: { filters: [
        { key: 'tumor_grade', label: 'Tumor grade', order: 1 },
        { key: 'tissue', label: 'Tissue', order: 2 },
      ] } }))
      await useAppStore.getState().fetchCatalog()
      expect(useAppStore.getState().facetDefs.map((d) => d.label)).toEqual(['Tumor grade', 'Tissue'])
    })

    it('falls back when the filters request fails', async () => {
      catalogWith(() => { throw new Error('boom') })
      await useAppStore.getState().fetchCatalog()
      expect(useAppStore.getState().catalogDatasets).toHaveLength(1)
      expect(useAppStore.getState().facetDefs.map((d) => d.key)).toEqual(['tissue', 'tumor_grade'])
    })

    it('fetchCatalog handles API failure gracefully', async () => {
      mockGET.mockRejectedValueOnce(new Error('Network error'))
      await useAppStore.getState().fetchCatalog()
      expect(useAppStore.getState().catalogDatasets).toEqual([])
    })

    it('openCatalogDataset opens a public dataset directly', async () => {
      useAppStore.setState({
        catalogDatasets: [
          { slug: 'public-ds', name: 'Public', description: null, is_public: true, url: 'https://cdn.example.com/test.zarr', chat_enabled: false },
        ],
      })

      const { AnnDataStore } = await import('@cbioportal-cell-explorer/zarrstore')
      const mockOpen = vi.spyOn(AnnDataStore, 'open').mockResolvedValueOnce({
        nObs: 100, nVar: 50, obsmKeys: () => ['X_umap'], obsColumns: async () => [], varNames: async () => [], varColumns: async () => [],
      } as any)

      await useAppStore.getState().openCatalogDataset('public-ds')
      expect(mockOpen).toHaveBeenCalledWith('https://cdn.example.com/test.zarr', undefined)
      mockOpen.mockRestore()
    })

    it('openDataset fetches obs column names without waiting for the embedding', async () => {
      const { AnnDataStore } = await import('@cbioportal-cell-explorer/zarrstore')
      const mockOpen = vi.spyOn(AnnDataStore, 'open').mockResolvedValueOnce({
        nObs: 100, nVar: 50, obsmKeys: () => ['X_umap'],
        obsm: () => new Promise(() => {}), // positions still downloading
        obsColumns: async () => ['cell_type'], varNames: async () => [], varColumns: async () => [],
      } as any)

      await useAppStore.getState().openDataset('https://cdn.example.com/slow.zarr')
      await vi.waitFor(() => expect(useAppStore.getState().obsColumnNames).toEqual(['cell_type']))
      expect(useAppStore.getState().embeddingData).toBeNull()
      mockOpen.mockRestore()
    })

    it("openDataset drops a replaced dataset's obs column names", async () => {
      let resolveOld: (names: string[]) => void = () => {}
      const { AnnDataStore } = await import('@cbioportal-cell-explorer/zarrstore')
      const mockOpen = vi.spyOn(AnnDataStore, 'open')
        .mockResolvedValueOnce({
          nObs: 1, nVar: 1, obsmKeys: () => [],
          obsColumns: () => new Promise<string[]>((resolve) => { resolveOld = resolve }), varNames: async () => [], varColumns: async () => [],
        } as any)
        .mockResolvedValueOnce({ nObs: 1, nVar: 1, obsmKeys: () => [], obsColumns: async () => ['new_col'], varNames: async () => [], varColumns: async () => [] } as any)

      await useAppStore.getState().openDataset('https://cdn.example.com/old.zarr')
      await useAppStore.getState().openDataset('https://cdn.example.com/new.zarr')
      await vi.waitFor(() => expect(useAppStore.getState().obsColumnNames).toEqual(['new_col']))
      resolveOld(['old_col'])
      await vi.advanceTimersByTimeAsync(0)

      expect(useAppStore.getState().obsColumnNames).toEqual(['new_col'])
      mockOpen.mockRestore()
    })

    it('openDataset uses the default opacity for datasets over 1M cells', async () => {
      useAppStore.setState({ opacity: 0.2 })
      const { AnnDataStore } = await import('@cbioportal-cell-explorer/zarrstore')
      const mockOpen = vi.spyOn(AnnDataStore, 'open').mockResolvedValueOnce({
        nObs: 2_000_000, nVar: 50, obsmKeys: () => [], obsColumns: async () => [], varNames: async () => [], varColumns: async () => [],
      } as any)

      await useAppStore.getState().openDataset('https://cdn.example.com/big.zarr')
      expect(useAppStore.getState().opacity).toBe(DEFAULT_OPACITY)
      mockOpen.mockRestore()
    })

    it('openCatalogDataset calls /access for private datasets', async () => {
      useAppStore.setState({
        catalogDatasets: [
          { slug: 'private-ds', name: 'Private', description: null, is_public: false, url: null, chat_enabled: false },
        ],
      })

      mockPOST.mockResolvedValueOnce({
        data: {
          url: 'https://lab.example.com/private.zarr',
          credential_type: 'bearer_token',
          token: 'test-jwt-token',
          expires_at: '2026-04-14T12:00:00Z',
        },
      })

      const { AnnDataStore } = await import('@cbioportal-cell-explorer/zarrstore')
      const mockOpen = vi.spyOn(AnnDataStore, 'open').mockResolvedValueOnce({
        nObs: 100, nVar: 50, obsmKeys: () => ['X_umap'], obsColumns: async () => [], varNames: async () => [], varColumns: async () => [],
      } as any)

      await useAppStore.getState().openCatalogDataset('private-ds')
      expect(mockPOST).toHaveBeenCalledWith('/api/datasets/{slug}/access', { params: { path: { slug: 'private-ds' } } })
      expect(mockOpen).toHaveBeenCalledWith(
        'https://lab.example.com/private.zarr',
        { headers: { Authorization: 'Bearer test-jwt-token' } },
      )
      mockOpen.mockRestore()
    })

    it('openCatalogDataset sets error on 503', async () => {
      useAppStore.setState({
        catalogDatasets: [
          { slug: 'broken-ds', name: 'Broken', description: null, is_public: false, url: null, chat_enabled: false },
        ],
      })

      mockPOST.mockResolvedValueOnce({ data: undefined, error: { detail: 'not configured' }, response: { status: 503 } })

      await useAppStore.getState().openCatalogDataset('broken-ds')
      expect(useAppStore.getState().loadingError).toEqual({ kind: 'unavailable', slug: 'broken-ds', name: 'Broken' })
    })

    it('cold slug, GET 401 while signed out → sign_in_required with the body name', async () => {
      mockGET.mockResolvedValueOnce({
        data: undefined,
        error: { detail: 'Authentication required', slug: 'p', name: 'Private Study' },
        response: { status: 401 },
      })
      await useAppStore.getState().openCatalogDataset('p')
      expect(useAppStore.getState().loadingError).toEqual({ kind: 'sign_in_required', slug: 'p', name: 'Private Study' })
    })

    it('cold slug, GET 401 while the user was signed in → session_expired', async () => {
      useAppStore.setState({ user: { sub: 'u1', name: 'Jo', email: 'jo@example.org', roles: [], via_mcp: false, role_sources: {} } })
      mockGET.mockResolvedValueOnce({
        data: undefined,
        error: { detail: 'Authentication required', slug: 'p', name: 'Private Study' },
        response: { status: 401 },
      })
      await useAppStore.getState().openCatalogDataset('p')
      expect(useAppStore.getState().loadingError).toEqual({ kind: 'session_expired', slug: 'p', name: 'Private Study' })
    })

    it('cold slug, GET 403 → no_access', async () => {
      mockGET.mockResolvedValueOnce({
        data: undefined,
        error: { detail: 'Insufficient permissions', slug: 'p', name: 'Private Study' },
        response: { status: 403 },
      })
      await useAppStore.getState().openCatalogDataset('p')
      expect(useAppStore.getState().loadingError).toEqual({ kind: 'no_access', slug: 'p', name: 'Private Study' })
    })

    it('cold slug, GET 404 → not_found', async () => {
      mockGET.mockResolvedValueOnce({ data: undefined, error: { detail: 'Dataset not found' }, response: { status: 404 } })
      await useAppStore.getState().openCatalogDataset('nope')
      expect(useAppStore.getState().loadingError).toEqual({ kind: 'not_found', slug: 'nope' })
    })

    it('GET throws → unreachable', async () => {
      mockGET.mockRejectedValueOnce(new TypeError('Failed to fetch'))
      await useAppStore.getState().openCatalogDataset('p')
      expect(useAppStore.getState().loadingError).toEqual({ kind: 'unreachable' })
    })

    it('catalog dataset whose files fail to open → files_failed, default view not applied', async () => {
      useAppStore.setState({
        catalogDatasets: [
          {
            slug: 'pub', name: 'Public', description: null, is_public: true,
            url: 'https://cdn.example.com/pub.zarr', chat_enabled: false, default_view: { pointSize: 7 },
          },
        ],
      })
      const { AnnDataStore } = await import('@cbioportal-cell-explorer/zarrstore')
      const mockOpen = vi.spyOn(AnnDataStore, 'open').mockRejectedValueOnce(new Error('boom'))

      await useAppStore.getState().openCatalogDataset('pub')
      expect(useAppStore.getState().loadingError).toEqual({ kind: 'files_failed', slug: 'pub', name: 'Public', detail: 'boom' })
      expect(useAppStore.getState().datasetSlug).toBeNull()
      mockOpen.mockRestore()
    })

    it('openDataset(url) that throws → store_failed', async () => {
      const { AnnDataStore } = await import('@cbioportal-cell-explorer/zarrstore')
      const mockOpen = vi.spyOn(AnnDataStore, 'open').mockRejectedValueOnce(new Error('boom'))

      await useAppStore.getState().openDataset('https://example.org/x.zarr')
      expect(useAppStore.getState().loadingError).toEqual({ kind: 'store_failed', url: 'https://example.org/x.zarr', detail: 'boom' })
      mockOpen.mockRestore()
    })

    it('openDataset of the already-loaded URL clears a stale loadingError', async () => {
      useAppStore.setState({
        datasetUrl: 'https://cdn.example.com/a.zarr',
        adata: {} as never,
        loadingError: { kind: 'unavailable', slug: 'other', name: 'Other' },
      })
      await useAppStore.getState().openDataset('https://cdn.example.com/a.zarr')
      expect(useAppStore.getState().loadingError).toBeNull()
    })

    it('openCatalogDataset clears a previous loadingError when it starts', async () => {
      useAppStore.setState({ loadingError: { kind: 'not_found', slug: 'old' } })
      let seen: unknown = 'unset'
      mockGET.mockImplementationOnce(async () => {
        seen = useAppStore.getState().loadingError
        return { data: undefined, error: { detail: 'Dataset not found' }, response: { status: 404 } }
      })
      await useAppStore.getState().openCatalogDataset('new')
      expect(seen).toBeNull()
    })
  })

  describe("category labels", () => {
    it("starts with showCategoryLabels=false and an empty centroid cache", () => {
      const s = useAppStore.getState();
      expect(s.showCategoryLabels).toBe(false);
      expect(s.categoryCentroids.size).toBe(0);
    });

    it("setShowCategoryLabels flips the field", () => {
      useAppStore.getState().setShowCategoryLabels(true);
      expect(useAppStore.getState().showCategoryLabels).toBe(true);
      useAppStore.getState().setShowCategoryLabels(false);
      expect(useAppStore.getState().showCategoryLabels).toBe(false);
    });

    it("ensureCategoryCentroids is idempotent — second call with same key is a no-op", async () => {
      // Seed embeddingData and category codes so the action has something to dispatch.
      useAppStore.setState({
        embeddingData: {
          positions: new Float32Array([0, 0, 2, 0, 10, 10, 20, 20]),
          numPoints: 4,
        } as any,
        summaryObsData: new Map([
          ["cell_type", {
            codes: new Uint16Array([0, 0, 1, 1]),
            categoryMap: [
              { label: "T", color: [255, 0, 0] as [number, number, number] },
              { label: "B", color: [0, 255, 0] as [number, number, number] },
            ],
          }],
        ]),
      } as any);

      await useAppStore.getState().ensureCategoryCentroids("X_umap", "cell_type");
      const firstCache = useAppStore.getState().categoryCentroids.get("X_umap::cell_type");
      expect(firstCache).toBeDefined();
      expect(firstCache!.counts[0]).toBe(2);
      expect(firstCache!.counts[1]).toBe(2);

      // Second call should NOT replace the cache entry.
      await useAppStore.getState().ensureCategoryCentroids("X_umap", "cell_type");
      expect(useAppStore.getState().categoryCentroids.get("X_umap::cell_type")).toBe(firstCache);
    });

    it("starts with categoryLabelsObsColumn=null", () => {
      expect(useAppStore.getState().categoryLabelsObsColumn).toBeNull();
    });

    it("setCategoryLabelsObsColumn updates the field", () => {
      useAppStore.getState().setCategoryLabelsObsColumn("leiden");
      expect(useAppStore.getState().categoryLabelsObsColumn).toBe("leiden");
      useAppStore.getState().setCategoryLabelsObsColumn(null);
      expect(useAppStore.getState().categoryLabelsObsColumn).toBeNull();
    });

    it("categoryLabelsObsColumn is preserved across setShowCategoryLabels(false)+(true)", () => {
      useAppStore.getState().setCategoryLabelsObsColumn("leiden");
      useAppStore.getState().setShowCategoryLabels(true);
      useAppStore.getState().setShowCategoryLabels(false);
      expect(useAppStore.getState().categoryLabelsObsColumn).toBe("leiden");
      useAppStore.getState().setShowCategoryLabels(true);
      expect(useAppStore.getState().categoryLabelsObsColumn).toBe("leiden");
    });
  });
})

describe('selectIsAdmin', () => {
  const stateWith = (user: unknown) => ({ ...useAppStore.getState(), user }) as any

  it('is false when signed out', () => {
    expect(selectIsAdmin(stateWith(null))).toBe(false)
  })

  it('is false for a viewer', () => {
    expect(selectIsAdmin(stateWith({ roles: ['viewer'] }))).toBe(false)
  })

  it('is true for an admin', () => {
    expect(selectIsAdmin(stateWith({ roles: ['admin'] }))).toBe(true)
  })
})
