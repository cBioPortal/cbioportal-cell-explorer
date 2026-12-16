---
"@cbioportal-cell-explorer/highperformer": minor
"@cbioportal-cell-explorer/api-client": patch
---

Admin: each store keeps its own column links and default view. While a version that isn't live is selected, the Fields, Ontology mapping and Config tabs show and edit that draft, and Compare lists where its links differ from the live one's.

Admin: stores are numbered versions (v1, v2…) with a stage: Live, Previous (was live before), Ready (never live, passes the checks) or Draft (never live, something missing). Make live replaces Activate and lists what a Draft still lacks; Open in viewer opens the selected version.
