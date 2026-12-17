# @cbioportal-cell-explorer/api-client

## 0.5.1

### Patch Changes

- [#371](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/371) [`ea887f0`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/ea887f038da46687b77592e00c0a525a889c131c) Thanks [@hweej](https://github.com/hweej)! - Admin: Constant… on a field with terms picks an ontology term and confirms its mapping in one step; the term ID shows beside the constant.

- [#370](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/370) [`f9d8205`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/f9d8205ed9675f2285cc97b45a150482082a707d) Thanks [@hweej](https://github.com/hweej)! - Admin: a field mapping can name an optional column of ontology IDs (IDs from), which Suggest uses first; Cell Explorer no longer looks for ID columns on its own.

  Admin: the readiness ladder shows how far along a partly met next level is (for example "Core fields linked · 5 of 6 done"), and the Fields description on Field mapping is one short line.

- [#369](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/369) [`269574e`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/269574e6380d7b880025feeb159c2456b02f7760) Thanks [@hweej](https://github.com/hweej)! - Admin: each version keeps its own record of which column each field reads from, and its own default view. While a version that isn't live is selected, the Fields, Ontology mapping and Config tabs show and edit that version, and Compare lists the fields that would read from something else.

  Admin: stores are numbered versions (1, 2…); the live one carries a Live tag and the Stores tab shows when each was last live. Readiness replaces Level. While a version that isn't live is picked, the cards that follow it carry a "Version N" tag. Make live (on the Stores tab) replaces Activate and warns about filters with no source in that version; Open in viewer opens the selected version.

  Admin: the strata planner is removed from the Strata tab, to be revisited separately.

  Admin: field wording says what each field "reads from" (the Fields tab's Source column is now Reads from); "bound" is gone from Ontology mapping, which lists fields with values and fields with none.

  Admin: the dataset page's Fields tab is now Field mapping. The Fields page puts the homepage filters above the field list (the Filters tab is gone; old links still land there), marks the fixed fields "built-in", and explains Kind, Canonical column and Suggested names in "?" tooltips on their headers.

  Admin: the dataset page drops its Config tab: Access & features and the Default view sit on the Overview, and Remove dataset (which removes every version) is at the foot of the Stores tab, now called Versions (Add version; old links still open it). Each version's row has one "⋯" menu: Refresh metadata, Make live and Delete. On Ontology mapping, Confirm, History and Clear are icon buttons in fixed places.

## 0.5.0

### Minor Changes

- [#353](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/353) [`b655d4b`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/b655d4b4abbce0c0dc353dee958dbb0725cc16c1) Thanks [@hweej](https://github.com/hweej)! - Admin: read-only Datasources page; datasource responses carry `type_description`, and datasources can be deleted via the API

- [#355](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/355) [`9228ca1`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/9228ca1f4393ee9434b749a0a274db697f70cae5) Thanks [@hweej](https://github.com/hweej)! - Admin Logs page: browse recent server logs newest first, filter by level, kind, user, dataset, status or text (users are shown by email, with their name and id on hover), follow new lines live, load older lines (it keeps searching through empty pages and says how far back it looked), choose which columns show (User and Dataset start hidden), and open a record to see its full JSON, traceback and links to the user and dataset. API error messages now end with a request ref (from the server's X-Request-ID) so a report can be matched to its log lines.

- [#354](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/354) [`5f932e7`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5f932e75a1863aab9fddade67f139c2b8783b9e0) Thanks [@hweej](https://github.com/hweej)! - Admin Users and Roles pages: create and describe roles, grant roles, disable users, revoke MCP access and see why a user can or can't open each dataset; a disabled account sees a notice instead of Sign in; edit a dataset's public/private access and allowed roles from the dataset page; role tags show whether each role comes from the identity provider or was granted in the app; service accounts are marked and can be filtered on the Users page.

- [#357](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/357) [`95121a3`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/95121a37e835cd69314651cbbb2faeac93e9abac) Thanks [@hweej](https://github.com/hweej)! - Admin dataset page: Stores tab to add, refresh and delete a dataset's Zarr stores, and a store selector so the header summary and the Overview, Strata, Storage and Performance tabs can inspect any store (with Preview and Activate for inactive ones).

  The viewer honours `?dataset=<slug>&store=<id>` as an admin preview of an inactive store, with an info banner naming the store and dataset; chat is off during a preview, and visitors are unaffected.

- [#359](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/359) [`6739c17`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/6739c17c0a4dd6de77c54bb172e529c3c904b9ff) Thanks [@hweej](https://github.com/hweej)! - The viewer names genes by the gene symbol column the API records for each dataset instead of guessing from a list of column names. `GENE_SYMBOL_COLUMNS` is removed from zarrstore and `AnnDataStore.setGeneSymbolColumn` is added; datasets opened by raw URL show genes by var index until a label column is picked. The api-client gains the dataset descriptor types.

  The admin Overview tab's Contents card gains four rows per store: expression values, gene names column, gene ID type and gene annotation, each with what was auto-detected, and an Edit mode to override or reset them.

- [#360](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/360) [`57d345f`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/57d345fec79cf436667239441a94711888301a6f) Thanks [@hweej](https://github.com/hweej)! - Fields and bindings: homepage filter values now come from the API (`filter_values`), so a filter can be fed by a constant as well as a column. The admin gets a Fields tab listing every field (schema fields plus admin-made custom fields; filters are the fields shown in the homepage bar), and each dataset sets its sources per field: a column, a constant, none, or auto. Requires the matching cell-explorer-py release; the backend and frontend ship together.

- [#367](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/367) [`1847190`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/1847190051ef05e634c3a5505b9cdb4cf69e9922) Thanks [@hweej](https://github.com/hweej)! - Admin: a new Reference data page (under System) lists every ontology and gene list with its version, publisher and mapping counts; a row opens provenance, licence, per-field limits, older releases still in use, and a term lookup.

  The Ontology mapping page is one list of datasets: pick terms to narrow it, and filter by level, collection and suggestions. The dataset Ontology tab is renamed Ontology mapping.

- [#366](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/366) [`38a1c51`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/38a1c518cda04f875de5ca96818b8b2767dd3d20) Thanks [@hweej](https://github.com/hweej)! - Admin: datasets can be marked primary or derived on Config, the Overview shows each dataset's level, store changes show drift before activation, and a new Ontology mapping page searches datasets by term and shows mapping coverage.

- [#365](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/365) [`53e9fb8`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/53e9fb8a5cbbd20a146a28259be5b1a494bddd4e) Thanks [@hweej](https://github.com/hweej)! - Admin: map each dataset's raw column values to ontology terms, with suggestions, history, undo and restore.

## 0.4.0

### Minor Changes

- [#351](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/351) [`b30bfee`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/b30bfee3033be1ec7d940e96e558b0a18593fb74) Thanks [@hweej](https://github.com/hweej)! - Admin pages: datasets overview, editable dataset config, tags with per-dataset filter mapping, settings for priority filters, strata, a dataset's zarr storage layout, and its saved profiling sessions. Admins can turn on the viewer's profile bar with `?profile=1`.

## 0.3.1

### Patch Changes

- [#337](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/337) [`398af24`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/398af24911c44e396447efde00a7fecb3a1f9a99) Thanks [@hweej](https://github.com/hweej)! - Clear pages when a dataset can't be opened: sign in for private datasets, a request-access contact when your account lacks access, "not found" for unknown links, and "try again" only when something is actually broken.

## 0.3.0

### Minor Changes

- [#317](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/317) [`5ece91f`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5ece91f33592dc6b779625803ec86672152b8dcb) Thanks [@hweej](https://github.com/hweej)! - Show dataset attribution: a credit line on the plot (citation, license, details with the source link) for datasets whose collection carries attribution — including datasets opened by direct URL — and license, source and notes on the collection page.

## 0.2.5

### Patch Changes

- [#310](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/310) [`41aeeb5`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/41aeeb5cabb276091bdd01a1d650800ae88de960) Thanks [@hweej](https://github.com/hweej)! - Render operator-supplied branding when a deployment provides it.

  A deployment can supply its own logo, name, tagline and identity-band colours
  through the backend's `BRAND_DIR`; the brand arrives at runtime from
  `/api/info`, the same way the analytics id does, because one image is deployed
  to several environments. Supplying nothing keeps cBioPortal's identity exactly
  as it is today — the authored token literals remain the fallbacks, so an
  unbranded deployment renders unchanged.

  The cBioPortal attribution is not configurable. It renders in the landing header
  lockup as sub-text beneath "Cell Explorer" and in the view-page bar, and
  "Cell Explorer" stays literal in the wordmark: an operator brands the surrounding
  identity, not the tool's name. There is no footer — the landing footer was removed
  and its attribution moved into the header.

  Also regenerates the API client for the new `brand` block on `/api/info`.

## 0.2.4

### Patch Changes

- [#308](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/308) [`5937d89`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5937d8962dfd254cbff07652f2eed592b6e12ad9) Thanks [@hweej](https://github.com/hweej)! - Load Google Analytics when the backend supplies a measurement id.

  The id arrives at runtime from `/api/info` rather than a build-time `VITE_`
  variable, because one image is deployed to several environments and a baked-in
  id could not differ between them. No id means no script is loaded at all — that
  is how a deployment opts out, and why the GitHub Pages build, which has no
  backend to ask, stays untracked.

  Page views are sent per route change carrying the full path, query string
  included, so which dataset was opened is visible in the reports.

  Embedded iframe views are deliberately not special-cased. The iframe loads this
  same app from the same origin, so it reports to the same property as a
  standalone visit; the embedding page reports to its own property, counting a
  different thing.

  Regenerates the API client, which also corrects `obs_columns` on the catalogue
  response from `string[]` to `ObsColumnInfo[]`.

## 0.2.3

### Patch Changes

- [#304](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/304) [`d2a4dac`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/d2a4dac3742f9fe8d5c20bda442e619d57eff7fc) Thanks [@hweej](https://github.com/hweej)! - Filter the catalogue by real facet values.

  The backend now ships `ObsColumnInfo[]` on `DatasetMetadataResponse`, with each
  column carrying a canonical `facet` key, so the sidebar runs on harvested values
  instead of the development fixture. `VITE_MOCK_FACETS` and `mockFacets.ts` are
  removed.

  Three judgements the frontend applies on top of the backend's designation:

  - Where several columns claim one facet, the column named like the facet wins.
    `cell_type` arrives from both `cell_type` (ontology labels) and
    `author_cell_type` (author shorthand); unioned they made 157 values of mixed
    vocabulary, and `disease` picked up `condition`'s "TST" and "fresh".
  - Facets whose catalogue-wide vocabulary exceeds 100 values are dropped, which
    excludes `donor` at 276 — identifiers, not filters.
  - `development_stage` is excluded by name. At 90 values of "1-month-old stage" /
    "10-year-old stage" it passes the ceiling but is a continuous axis expressed
    as strings, unusable as a checklist.

- [#304](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/304) [`ef91f05`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/ef91f0582143de5a6b6934a604da2e3e7e552a0f) Thanks [@hweej](https://github.com/hweej)! - Regenerate types against the current API spec, which now carries harvested store
  metadata (`n_obs`, `n_vars`, embedding keys) on the dataset responses.

## 0.2.2

### Patch Changes

- [#296](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/296) [`451f4c0`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/451f4c02e5b42d14ae7658e483b8eaa3b93d8fa3) Thanks [@hweej](https://github.com/hweej)! - Group datasets by collection in the catalog.

  The catalog now opens on a Collections tab listing studies rather than a flat
  list of every dataset, with `/collections/:slug` giving each study its own page
  showing its description, publication link, and datasets. Datasets belonging to
  no collection remain reachable under an "Ungrouped" heading, and the previous
  flat list is still available under "All datasets".

  The dataset list moved out of `Home` into a reusable `DatasetList` component so
  the collection page and the catalog share one implementation of store probing
  and access resolution.

  `api-client` is regenerated against the backend's collection endpoints.

## 0.2.1

### Patch Changes

- [#287](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/287) [`a80a076`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/a80a076d62a2400b82cc8d49cee67fd16237c19e) Thanks [@hweej](https://github.com/hweej)! - Apply a dataset's stored default view on load. When a catalog dataset has a curator-set `default_view` (coloring, cluster labels, point rendering) and no explicit `?config=` link is present, highperformer now applies it via `applyConfig()`. The generated API client exposes the new `default_view` field on `DatasetResponse`.

## 0.2.0

### Minor Changes

- [#255](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/255) [`f691ec8`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/f691ec811223156f8e9aad4a27f9ef3ea737bc99) Thanks [@hweej](https://github.com/hweej)! - Wire the chat-panel UI to the new per-dataset and per-user chat gates from
  cell-explorer-py. The chat tab on the View page is now hidden when
  `dataset.chat_enabled` is false. When the tab is visible but the user's
  `permission.can_chat` is false, ChatPanel renders a `ChatPermissionBanner`
  (sign-in CTA for anonymous, contact-admin copy for missing role) instead of
  the chat input. The api-client is regenerated to expose `chat_enabled` on
  the dataset shapes and a `permission` field on `ContextResponse`.

- [#256](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/256) [`1b54449`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/1b54449ccbd34e84c43aa388089f7043a7f547c6) Thanks [@hweej](https://github.com/hweej)! - Add chat thread persistence and history. The chat tab now opens to a list of
  past conversations on the current dataset. Click a thread to resume it (history
  hydrates into the reducer); click "+ New chat" to start a fresh one (auto-titled
  from the first user message after the stream's `thread_open` event). Hover a
  row to reveal a delete button, confirmed via `Modal.confirm` and persisted via
  `DELETE /api/chat/{slug}/threads/{id}`. ChatPanel becomes a mode-based router
  (list / new / active), with the conversation render extracted into a dedicated
  `ConversationView` component. `useChatTurn`'s `start()` and `chat.streamTurn()`
  gain a `threadId` parameter the route uses to attribute messages.

## 0.1.0

### Minor Changes

- [#238](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/238) [`75e7b30`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/75e7b306da65806e65b18ec5de24091d87d84aa8) Thanks [@hweej](https://github.com/hweej)! - Add chat panel to the right sidebar. Wraps the existing Summary panel in antd Tabs so users can switch between `Summary` and `Chat`. The chat panel streams answers from the new `/api/chat/{slug}` backend (cell-explorer-py PR [#64](https://github.com/cBioPortal/cbioportal-cell-explorer/issues/64)), renders markdown including GFM tables, supports stop / retry / auto-scroll, and dispatches agent `ui_action` events into `applyConfig` so the agent can update the view (color, embedding, etc.). The Chat tab is hidden unless the backend reports `chat_enabled: true` (set when `ANTHROPIC_API_KEY` is configured).

- [#221](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/221) [`f6e676a`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/f6e676af2a931f54a44cea33f043b63a79bed7fc) Thanks [@hweej](https://github.com/hweej)! - Add Keycloak auth support: typed API client with openapi-fetch, auth state in store, sign in/out UI in sidebar
