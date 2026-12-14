---
"@cbioportal-cell-explorer/zarrstore": minor
"@cbioportal-cell-explorer/highperformer": minor
"@cbioportal-cell-explorer/api-client": minor
---

The viewer names genes by the gene symbol column the API records for each dataset instead of guessing from a list of column names. `GENE_SYMBOL_COLUMNS` is removed from zarrstore and `AnnDataStore.setGeneSymbolColumn` is added; datasets opened by raw URL show genes by var index until a label column is picked. The api-client gains the dataset descriptor types.

The admin Overview tab's Contents card gains four rows per store: expression values, gene names column, gene ID type and gene annotation, each with what was auto-detected, and an Edit mode to override or reset them.
