---
"@cbioportal-cell-explorer/zarrstore": minor
"@cbioportal-cell-explorer/highperformer": minor
"@cbioportal-cell-explorer/api-client": minor
---

The viewer names genes by the gene symbol column the API records for each dataset instead of guessing from a list of column names. `GENE_SYMBOL_COLUMNS` is removed from zarrstore and `AnnDataStore.setGeneSymbolColumn` is added; datasets opened by raw URL show genes by var index until a label column is picked. The api-client gains the dataset descriptor types.

The admin Overview tab gains a Descriptors card: per store, the effective and detected value type, gene symbol column, gene ID type and gene reference, with overrides and reset.
