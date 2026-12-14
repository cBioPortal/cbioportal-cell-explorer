---
"@cbioportal-cell-explorer/highperformer": minor
"@cbioportal-cell-explorer/api-client": minor
---

Admin dataset page: Stores tab to add, refresh and delete a dataset's Zarr stores, and a store selector so the Overview, Strata, Storage and Performance tabs can inspect any store (with Preview and Activate for inactive ones).

The viewer honours `?dataset=<slug>&store=<id>` as an admin preview of an inactive store, with an info banner; visitors are unaffected.
