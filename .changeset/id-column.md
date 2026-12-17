---
"@cbioportal-cell-explorer/highperformer": patch
"@cbioportal-cell-explorer/api-client": patch
---

Admin: a field mapping can name an optional column of ontology IDs (IDs from), which Suggest uses first; Cell Explorer no longer looks for ID columns on its own.

Admin: the readiness ladder shows how far along a partly met next level is (for example "Core fields linked · 5 of 6 done"), and the Fields description on Field mapping is one short line.
