# @cbioportal-cell-explorer/zarrstore

## 0.7.0

### Minor Changes

- [#376](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/376) [`5dba257`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5dba257db51a83fa3a7827b60a03de17eec30668) Thanks [@hweej](https://github.com/hweej)! - Admin: Diagnostics → Storage shows a selected key's decoded values a page at a time (labels for categoricals, null for missing), and asks before a page that would read more than 20 MB. zarrstore can read a page of rows from an array or encoded column.

## 0.6.0

### Minor Changes

- [#359](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/359) [`6739c17`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/6739c17c0a4dd6de77c54bb172e529c3c904b9ff) Thanks [@hweej](https://github.com/hweej)! - The viewer names genes by the gene symbol column the API records for each dataset instead of guessing from a list of column names. `GENE_SYMBOL_COLUMNS` is removed from zarrstore and `AnnDataStore.setGeneSymbolColumn` is added; datasets opened by raw URL show genes by var index until a label column is picked. The api-client gains the dataset descriptor types.

  The admin Overview tab's Contents card gains four rows per store: expression values, gene names column, gene ID type and gene annotation, each with what was auto-detected, and an Edit mode to override or reset them.

- [#364](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/364) [`6721ee9`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/6721ee913583203638431721dd9dfd3d86d623c2) Thanks [@hweej](https://github.com/hweej)! - AnnDataStore.obsCodes reads a categorical obs column's codes and categories without decoding every cell.

## 0.5.0

### Minor Changes

- [#351](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/351) [`b30bfee`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/b30bfee3033be1ec7d940e96e558b0a18593fb74) Thanks [@hweej](https://github.com/hweej)! - Admin pages: datasets overview, editable dataset config, tags with per-dataset filter mapping, settings for priority filters, strata, a dataset's zarr storage layout, and its saved profiling sessions. Admins can turn on the viewer's profile bar with `?profile=1`.

### Patch Changes

- [#351](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/351) [`5ee7388`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5ee73886a95a82df51f4ac8b8b825eb8a907a40a) Thanks [@hweej](https://github.com/hweej)! - Fix strata group labels landing under the wrong columns when the stored labels are chunked across columns (e.g. Spectrum).

## 0.4.0

### Minor Changes

- [#315](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/315) [`fc09731`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/fc09731e4d1294057a481ea3a4410be252ea3680) Thanks [@hweej](https://github.com/hweej)! - Read stores written with pandas 3 and anndata 0.13, which store string columns and obs/var indexes as `nullable-string-array` (a `values` + `mask` group). Missing values in nullable integer, boolean and string columns are returned as `null`, and missing obs/var index entries stay `null` instead of becoming the string "null". Plain-array columns now open without an extra group probe, and index read errors are no longer reported as "not found".

## 0.3.1

### Patch Changes

- [#285](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/285) [`5c1e8a8`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5c1e8a8ec5e97cab7c72d7337d16421f42d7b17f) Thanks [@hweej](https://github.com/hweej)! - Recognize `gene` as a gene-symbol column candidate. Datasets like
  egfr_all_cells.zarr store symbols in a column literally named `gene` rather
  than the common `feature_name` / `gene_symbol` conventions. Added at the
  end of the priority list so canonical columns still win when both exist.
  Mirrors the matching backend change.

## 0.3.0

### Minor Changes

- [#276](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/276) [`61fde5f`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/61fde5fa82857df655649e0b817558a6f6ab03b7) Thanks [@hweej](https://github.com/hweej)! - Add `StrataStore`, a companion to `AnnDataStore` that reads per-stratum
  aggregate tables (`uns/strata/coarse_*` and `uns/strata/atomic`) written by
  `cell2zarr build-strata`. Discovery methods are synchronous (from
  consolidated metadata); reads are promise-cached and abort-aware and emit
  `czl:strata:*` profile measures. Standalone helpers `findCoarseByAxes` and
  `findCoarseCovering` are exported alongside the class. Pure-function
  helpers `strataMeans`, `strataFracExpressing`, `strataVariances`, and
  `dotplotData` derive quantities from a loaded `StrataTable`. AnnDataStore
  is unchanged.

## 0.2.0

### Minor Changes

- [#223](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/223) [`3b6a076`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/3b6a076ade457f6cea378fc546eb9f9fa98924f0) Thanks [@hweej](https://github.com/hweej)! - Add dataset catalog integration with credential minting for private zarr stores. ZarrStore.open() and AnnDataStore.open() accept optional overrides for auth headers. Home page shows tabbed Catalog/My URLs with status probing. UserAvatar component with popover sign-out. Support ?dataset=slug URL param and config serialization.
