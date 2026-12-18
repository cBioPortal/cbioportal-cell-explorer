export { ZarrStore } from "./ZarrStore";
export { AnnDataStore } from "./AnnDataStore";
export { ConsolidatedStore, buildV3Cache, buildV2Cache } from "./ConsolidatedStore";
export { InstrumentedStore } from "./InstrumentedStore";
export type { FetchStats } from "./InstrumentedStore";
export { ProfileCollector } from "./ProfileCollector";
export type { ProfileEntry, ChunkInfo, FetchInfo } from "./ProfileCollector";
export {
  readArray,
  readArraySliced,
  toStringArray,
  decodeCategorical,
  decodeCategoricalCodes,
  decodeColumn,
  decodeDataframe,
  decodeNullable,
  decodeNullableString,
  decodeIndex,
  decodeSparseMatrix,
  sparseToDense,
  decodeNode,
} from "./decoders";
export type {
  ArrayResult,
  SparseMatrix,
  Categorical,
  CategoricalCodes,
  Nullable,
  Dataframe,
  DecodeNodeResult,
  OpenFn,
} from "./decoders";

// Strata layer
export { readRows, readScalar } from "./rowDecoders";
export type { CellValue, RowsOpener, RowsPage } from "./rowDecoders";
export { StrataStore, findCoarseByAxes, findCoarseCovering } from "./StrataStore";
export type {
  StrataTable,
  CoarseStrataTable,
  AtomicStrataTable,
} from "./StrataStore";
export {
  strataMeans,
  strataFracExpressing,
  strataVariances,
  dotplotData,
} from "./strataHelpers";
