---
"@cbioportal-cell-explorer/highperformer": minor
"@cbioportal-cell-explorer/api-client": patch
---

Admin: each version keeps its own record of which column each field reads from, and its own default view. While a version that isn't live is selected, the Fields, Ontology mapping and Config tabs show and edit that version, and Compare lists the fields that would read from something else.

Admin: stores are numbered versions (1, 2…); the live one carries a Live tag and the Stores tab shows when each was last live. Readiness replaces Level. While a version that isn't live is picked, the cards that follow it carry a "Version N" tag. Make live (on the Stores tab) replaces Activate and warns about filters with no source in that version; Open in viewer opens the selected version.

Admin: the strata planner is removed from the Strata tab, to be revisited separately.

Admin: field wording says what each field "reads from" (the Fields tab's Source column is now Reads from); "bound" is gone from Ontology mapping, which lists fields with values and fields with none.

Admin: the dataset page's Fields tab is now Field mapping. The Fields page puts the homepage filters above the field list (the Filters tab is gone; old links still land there), marks the fixed fields "built-in", and explains Kind, Canonical column and Suggested names in "?" tooltips on their headers.

Admin: the dataset page drops its Config tab: Access & features and the Default view sit on the Overview, and Remove dataset (which removes every version) is at the foot of the Stores tab, now called Versions (Add version; old links still open it). Each version's row has one "⋯" menu: Refresh metadata, Make live and Delete. On Ontology mapping, Confirm, History and Clear are icon buttons in fixed places.
