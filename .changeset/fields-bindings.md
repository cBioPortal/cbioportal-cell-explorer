---
"@cbioportal-cell-explorer/api-client": minor
"@cbioportal-cell-explorer/highperformer": minor
---

Fields and bindings: homepage filter values now come from the API (`filter_values`), so a filter can be fed by a constant as well as a column. The admin gets a Fields tab listing every field (schema fields plus admin-made custom fields; filters are the fields shown in the homepage bar), and each dataset sets its sources per field: a column, a constant, none, or auto. Requires the matching cell-explorer-py release; the backend and frontend ship together.
