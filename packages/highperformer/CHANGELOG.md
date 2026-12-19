# @cbioportal-cell-explorer/highperformer

## 0.21.1

### Patch Changes

- [#381](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/381) [`fc24776`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/fc24776ecbf47fd2b30f6da5c79ded38f81e035a) Thanks [@hweej](https://github.com/hweej)! - Readiness: Ontology mapped shows progress over the linked core fields (green once they are all confirmed), and Metadata is "In progress" (gold) once either step has started.

- [#379](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/379) [`bc7f5b3`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/bc7f5b38cacc454d20c6525ab831574c34e1fae9) Thanks [@hweej](https://github.com/hweej)! - Admin Ontology mapping: "Suggest all" moves from under the field list into a menu on the Suggest button ("Suggest for <field>" / "Suggest for all fields").

## 0.21.0

### Minor Changes

- [#377](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/377) [`51c48bb`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/51c48bb6788643a8494114ee90941ce09e9a7476) Thanks [@hweej](https://github.com/hweej)! - Admin: readiness is one chip with Explore, Metadata and Chat sections (strata now count toward Chat), and the datasets list shows readiness dots with Explore, Metadata, Chat and Access filters.

### Patch Changes

- [#374](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/374) [`c11e728`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/c11e728f5709e038d4c27185e2c14591ff59e214) Thanks [@hweej](https://github.com/hweej)! - Admin: the Fields page lists the fields above the homepage filters, Fields has a list icon in the sidebar, and "schema" is marked as a schema doc that is coming soon.

- [#378](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/378) [`eea235d`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/eea235d347a025fa11462520582d4c9337214daa) Thanks [@hweej](https://github.com/hweej)! - Admin Ontology mapping: a term search with no match offers the placeholders (e.g. unknown) with a hint, and the Confirm button says how many placeholders it will accept.

- [#376](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/376) [`5dba257`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5dba257db51a83fa3a7827b60a03de17eec30668) Thanks [@hweej](https://github.com/hweej)! - Admin: Diagnostics → Storage shows a selected key's decoded values a page at a time (labels for categoricals, null for missing), and asks before a page that would read more than 20 MB. zarrstore can read a page of rows from an array or encoded column.

- Updated dependencies [[`5dba257`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5dba257db51a83fa3a7827b60a03de17eec30668)]:
  - @cbioportal-cell-explorer/zarrstore@0.7.0

## 0.20.0

### Minor Changes

- [#368](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/368) [`4a6f572`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/4a6f57272c3411730070e532a3b05fcde23d0dc7) Thanks [@hweej](https://github.com/hweej)! - Admin: each collection has its own page (details, datasets, add dataset here), opened from the Datasets list; the Collections page is gone.

- [#368](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/368) [`07eaaa4`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/07eaaa4f9e9782b08068a0ab52799c00c2619e12) Thanks [@hweej](https://github.com/hweej)! - Admin: a dataset's name, collection and description are edited together in one Edit dataset dialog, replacing the header's separate pencil buttons.

- [#368](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/368) [`c2fcf6d`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/c2fcf6d66eeff59e3d73f9889ebd4385c29328df) Thanks [@hweej](https://github.com/hweej)! - Admin: slimmer dataset header (Datasets / collection trail, title, Open in viewer, size and status). Collection, slug and description move to a Details card on Overview with its own Edit; Refresh metadata and the last harvest move into the Storage card.

- [#368](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/368) [`ba6b4b4`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/ba6b4b45c5ea30c59cfe75b1685b202bfe3c0624) Thanks [@hweej](https://github.com/hweej)! - Admin: a dataset's status (harvest, explorable, level, filters, strata, access, chat) shows once, as clickable chips in the header on every tab, instead of twice.

- [#368](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/368) [`49ef891`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/49ef891d5a87bd914d40d7f9269197f81f2d8776) Thanks [@hweej](https://github.com/hweej)! - Admin: dataset levels have plain names (Can't open, Opens in viewer, Core fields linked, Ontology mapped); clicking the Level chip explains each level and links to what is missing for the next one. The separate Explorable chip is folded into it.

- [#369](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/369) [`269574e`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/269574e6380d7b880025feeb159c2456b02f7760) Thanks [@hweej](https://github.com/hweej)! - Admin: each version keeps its own record of which column each field reads from, and its own default view. While a version that isn't live is selected, the Fields, Ontology mapping and Config tabs show and edit that version, and Compare lists the fields that would read from something else.

  Admin: stores are numbered versions (1, 2…); the live one carries a Live tag and the Stores tab shows when each was last live. Readiness replaces Level. While a version that isn't live is picked, the cards that follow it carry a "Version N" tag. Make live (on the Stores tab) replaces Activate and warns about filters with no source in that version; Open in viewer opens the selected version.

  Admin: the strata planner is removed from the Strata tab, to be revisited separately.

  Admin: field wording says what each field "reads from" (the Fields tab's Source column is now Reads from); "bound" is gone from Ontology mapping, which lists fields with values and fields with none.

  Admin: the dataset page's Fields tab is now Field mapping. The Fields page puts the homepage filters above the field list (the Filters tab is gone; old links still land there), marks the fixed fields "built-in", and explains Kind, Canonical column and Suggested names in "?" tooltips on their headers.

  Admin: the dataset page drops its Config tab: Access & features and the Default view sit on the Overview, and Remove dataset (which removes every version) is at the foot of the Stores tab, now called Versions (Add version; old links still open it). Each version's row has one "⋯" menu: Refresh metadata, Make live and Delete. On Ontology mapping, Confirm, History and Clear are icon buttons in fixed places.

### Patch Changes

- [#371](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/371) [`ea887f0`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/ea887f038da46687b77592e00c0a525a889c131c) Thanks [@hweej](https://github.com/hweej)! - Admin: Constant… on a field with terms picks an ontology term and confirms its mapping in one step; the term ID shows beside the constant.

- [#370](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/370) [`f9d8205`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/f9d8205ed9675f2285cc97b45a150482082a707d) Thanks [@hweej](https://github.com/hweej)! - Admin: a field mapping can name an optional column of ontology IDs (IDs from), which Suggest uses first; Cell Explorer no longer looks for ID columns on its own.

  Admin: the readiness ladder shows how far along a partly met next level is (for example "Core fields linked · 5 of 6 done"), and the Fields description on Field mapping is one short line.

- Updated dependencies [[`ea887f0`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/ea887f038da46687b77592e00c0a525a889c131c), [`f9d8205`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/f9d8205ed9675f2285cc97b45a150482082a707d), [`269574e`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/269574e6380d7b880025feeb159c2456b02f7760)]:
  - @cbioportal-cell-explorer/api-client@0.5.1

## 0.19.0

### Minor Changes

- [#362](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/362) [`8b7083f`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/8b7083f0c6377906e3769e8a82ee8ea55907f449) Thanks [@hweej](https://github.com/hweej)! - Admin: add datasets, datasources and collections; remove a dataset; Collections page; a page per role; grant a role by typed name before anyone holds it.

- [#353](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/353) [`b655d4b`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/b655d4b4abbce0c0dc353dee958dbb0725cc16c1) Thanks [@hweej](https://github.com/hweej)! - Admin: read-only Datasources page; datasource responses carry `type_description`, and datasources can be deleted via the API

- [#363](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/363) [`6a9b4b7`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/6a9b4b7232e4c13eb192689f3b8b392b369eb29a) Thanks [@hweej](https://github.com/hweej)! - Admin: Filters tab shows each filter's homepage state; Mapping shows one field or all fields; apply a suggested column to all its datasets at once.

- [#358](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/358) [`4dc60ad`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/4dc60ad21830650aa7d11632dbce19f32c8ad244) Thanks [@hweej](https://github.com/hweej)! - Admin: the Tags page is now **Fields**, with the main filter list (add, rename, turn on/off, reorder) as its first tab, Filters, ahead of Mapping and Columns. The Settings page, which held only that list, is gone. The dataset page's Tags tab is now Fields. Old `/admin/tags`, `/admin/settings` and `?tab=tags` links redirect.

- [#361](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/361) [`1304023`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/13040231ceb01169ee2a5700c666008472bcaad9) Thanks [@hweej](https://github.com/hweej)! - Admin: grouped sidebar; dataset page tabs Overview (with a readiness strip), Fields, Config, Stores, Strata and Diagnostics; one Refresh in the header; failed harvests link to logs; problem filters explain themselves.

- [#355](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/355) [`9228ca1`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/9228ca1f4393ee9434b749a0a274db697f70cae5) Thanks [@hweej](https://github.com/hweej)! - Admin Logs page: browse recent server logs newest first, filter by level, kind, user, dataset, status or text (users are shown by email, with their name and id on hover), follow new lines live, load older lines (it keeps searching through empty pages and says how far back it looked), choose which columns show (User and Dataset start hidden), and open a record to see its full JSON, traceback and links to the user and dataset. API error messages now end with a request ref (from the server's X-Request-ID) so a report can be matched to its log lines.

- [#355](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/355) [`4792ee7`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/4792ee7304c5a2947fe3ab5cec579c6c73a5aa6f) Thanks [@hweej](https://github.com/hweej)! - Admin dataset page: a Refresh metadata button (in the Overview's Harvest card, and where the Strata tab says strata are unknown) re-reads the dataset's summary from its store and shows the new harvest time, strata and any error in place.

- [#364](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/364) [`6601b36`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/6601b366ae720b065288d34708c49f1a0851eb36) Thanks [@hweej](https://github.com/hweej)! - Admin: compare an inactive store with the active one, a banner while previewing one, and a strata planner on the Strata tab.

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

### Patch Changes

- Updated dependencies [[`b655d4b`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/b655d4b4abbce0c0dc353dee958dbb0725cc16c1), [`9228ca1`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/9228ca1f4393ee9434b749a0a274db697f70cae5), [`5f932e7`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5f932e75a1863aab9fddade67f139c2b8783b9e0), [`95121a3`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/95121a37e835cd69314651cbbb2faeac93e9abac), [`6739c17`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/6739c17c0a4dd6de77c54bb172e529c3c904b9ff), [`57d345f`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/57d345fec79cf436667239441a94711888301a6f), [`1847190`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/1847190051ef05e634c3a5505b9cdb4cf69e9922), [`38a1c51`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/38a1c518cda04f875de5ca96818b8b2767dd3d20), [`53e9fb8`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/53e9fb8a5cbbd20a146a28259be5b1a494bddd4e), [`6721ee9`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/6721ee913583203638431721dd9dfd3d86d623c2)]:
  - @cbioportal-cell-explorer/api-client@0.5.0
  - @cbioportal-cell-explorer/zarrstore@0.6.0

## 0.18.0

### Minor Changes

- [#351](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/351) [`b30bfee`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/b30bfee3033be1ec7d940e96e558b0a18593fb74) Thanks [@hweej](https://github.com/hweej)! - Admin pages: datasets overview, editable dataset config, tags with per-dataset filter mapping, settings for priority filters, strata, a dataset's zarr storage layout, and its saved profiling sessions. Admins can turn on the viewer's profile bar with `?profile=1`.

### Patch Changes

- Updated dependencies [[`b30bfee`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/b30bfee3033be1ec7d940e96e558b0a18593fb74), [`0c60be1`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/0c60be13b0107a80c63497ae020190ca3ab891a5), [`5ee7388`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5ee73886a95a82df51f4ac8b8b825eb8a907a40a)]:
  - @cbioportal-cell-explorer/zarrstore@0.5.0
  - @cbioportal-cell-explorer/api-client@0.4.0
  - @cbioportal-cell-explorer/profiler@0.2.1

## 0.17.1

### Patch Changes

- [#349](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/349) [`93e0b07`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/93e0b070be5d478165ab6b39c1cd0b649a8d12b8) Thanks [@hweej](https://github.com/hweej)! - A dataset's default view (coloring and labels) is no longer lost on slow connections. Large datasets such as the CRC atlas (4.3M cells) could take over 30 seconds to download on mobile data, after which the default view was silently dropped and the plot stayed gray. Column and gene names are now fetched as soon as the dataset opens instead of after the cell positions, and the wait for them is 2 minutes.

## 0.17.0

### Minor Changes

- [#347](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/347) [`57aa939`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/57aa9399f37d1a68897298be5d9f2a682b8ac6eb) Thanks [@hweej](https://github.com/hweej)! - On phones and narrow windows, a dataset's default view no longer turns on category labels when the label column has more than 12 values (e.g. the CRC atlas's 44 cell types), which covered the plot. Labels turned on in Settings or by chat still show; desktop is unchanged.

## 0.16.0

### Minor Changes

- [#345](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/345) [`7953722`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/79537228c176e183f5087389ddaa96a31165f1bd) Thanks [@hweej](https://github.com/hweej)! - Smoother pan and zoom on the plot: a flick glides briefly after release, zoom reaches 256x past fit-to-view (was 16x) and 2x out, and phones and tablets draw the plot at 1x pixel density so panning millions of points stays fluid.

## 0.15.0

### Minor Changes

- [#343](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/343) [`2844b71`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/2844b71ffa2901fde33b7a4921917c3433e363cb) Thanks [@hweej](https://github.com/hweej)! - Homepage and collection pages on phones: datasets show as cards with cells, genes, status and collection under the name, plus a sort menu; the homepage filters open in a bottom sheet from a "Filters" button instead of stacking above the list.

## 0.14.0

### Minor Changes

- [#341](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/341) [`677d0ae`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/677d0ae975ae27e3a5404f2066e94fd66775bd58) Thanks [@hweej](https://github.com/hweej)! - Chat without signing in on datasets that allow it: a "Sign in to keep your conversations" note shows while chatting signed out, and hitting the signed-out chat limit shows a plain message instead of an HTTP error.

## 0.13.0

### Minor Changes

- [#340](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/340) [`21e5f77`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/21e5f773fe44174f8412a3a069a54c98dc59ca3a) Thanks [@hweej](https://github.com/hweej)! - On phones and narrow windows the dataset page shows the plot full-screen with chat in a pull-up sheet; settings and the summary are behind ⚙. When the assistant changes the plot, the sheet steps down so the change is visible.

- [#338](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/338) [`02f5d68`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/02f5d68821b9e536cfa8c41ed00c42c3f9094ad1) Thanks [@hweej](https://github.com/hweej)! - Sign out takes you to the home page, and the next sign-in asks which account to use. A new "Switch account" in the avatar menu (and "Sign in with a different account" on the no-access page) goes straight to the account chooser and returns you to the same page.

## 0.12.0

### Minor Changes

- [#334](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/334) [`dd4d331`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/dd4d3315b30609316f1c861ef37f8559dd03c8f2) Thanks [@hweej](https://github.com/hweej)! - Private datasets served through CloudFront with signed cookies now load: their probe and chunk fetches carry the cookies `/access` sets, and access is renewed before the cookies expire while the dataset stays open.

- [#337](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/337) [`398af24`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/398af24911c44e396447efde00a7fecb3a1f9a99) Thanks [@hweej](https://github.com/hweej)! - Clear pages when a dataset can't be opened: sign in for private datasets, a request-access contact when your account lacks access, "not found" for unknown links, and "try again" only when something is actually broken.

### Patch Changes

- [#335](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/335) [`e0c099d`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/e0c099d8c2c4d5f24ad4b0e3d29cb70da4ec771f) Thanks [@hweej](https://github.com/hweej)! - No more "Session expired — please sign in again" pop-up. A 401 still shows you as signed out, so the header offers sign-in.

- Updated dependencies [[`398af24`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/398af24911c44e396447efde00a7fecb3a1f9a99)]:
  - @cbioportal-cell-explorer/api-client@0.3.1

## 0.11.0

### Minor Changes

- [#332](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/332) [`4844ecc`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/4844ecceb359a757a2f0087168cf6422e75698ae) Thanks [@hweej](https://github.com/hweej)! - Chat renders bar charts that compare a few groups (cell-type composition, cell counts, or gene expression per group) and a diverging bar of the top genes from a two-group comparison.

## 0.10.2

### Patch Changes

- [#328](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/328) [`3ef9f78`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/3ef9f7805e4ed35be30ecebfe011baa952ef5765) Thanks [@hweej](https://github.com/hweej)! - Switching embeddings with cluster labels shown no longer breaks the labels. The label layer could be carried over to the freshly mounted canvas, where it failed to initialize and logged WebGL errors (`getUniformBlockIndex … not of type 'WebGLProgram'`) on every frame.

- [#330](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/330) [`8006e95`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/8006e95a6c7122a6d3ca40d74062478279b9db5a) Thanks [@inodb](https://github.com/inodb)! - Signing in now returns you to the page you were on (e.g. a dataset view or collection) instead of the index page. Requires the backend `next` parameter on `/api/auth/login` (cBioPortal/cell-explorer-py).

## 0.10.1

### Patch Changes

- [#326](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/326) [`30eb847`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/30eb847836343f9399315d99df0791e0dd63eb96) Thanks [@hweej](https://github.com/hweej)! - Catalog datasets are no longer tagged "Local" after being opened. The viewer now remembers only URLs opened with `?url=`, the "Local" tag is gone, "Remove URL" appears only on URLs you added, and catalog URLs saved by earlier versions are cleared from the list.

## 0.10.0

### Minor Changes

- [#321](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/321) [`c9df771`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/c9df77178a0af4384650fdfeed2ef9e4b3e9c927) Thanks [@hweej](https://github.com/hweej)! - Default point size and opacity are now 1.0 for every dataset, replacing 0.5 (and 0.3 opacity for datasets over 1M cells). A dataset's default view or an explicit config still overrides them.

## 0.9.0

### Minor Changes

- [#317](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/317) [`5ece91f`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5ece91f33592dc6b779625803ec86672152b8dcb) Thanks [@hweej](https://github.com/hweej)! - Show dataset attribution: a credit line on the plot (citation, license, details with the source link) for datasets whose collection carries attribution — including datasets opened by direct URL — and license, source and notes on the collection page.

### Patch Changes

- Updated dependencies [[`5ece91f`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5ece91f33592dc6b779625803ec86672152b8dcb)]:
  - @cbioportal-cell-explorer/api-client@0.3.0

## 0.8.1

### Patch Changes

- [#315](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/315) [`fc09731`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/fc09731e4d1294057a481ea3a4410be252ea3680) Thanks [@hweej](https://github.com/hweej)! - Read stores written with pandas 3 and anndata 0.13, which store string columns and obs/var indexes as `nullable-string-array` (a `values` + `mask` group). Missing values in nullable integer, boolean and string columns are returned as `null`, and missing obs/var index entries stay `null` instead of becoming the string "null". Plain-array columns now open without an extra group probe, and index read errors are no longer reported as "not found".

- Updated dependencies [[`fc09731`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/fc09731e4d1294057a481ea3a4410be252ea3680)]:
  - @cbioportal-cell-explorer/zarrstore@0.4.0

## 0.8.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [[`41aeeb5`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/41aeeb5cabb276091bdd01a1d650800ae88de960)]:
  - @cbioportal-cell-explorer/api-client@0.2.5

## 0.7.0

### Minor Changes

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

### Patch Changes

- [#305](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/305) [`145d744`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/145d7443d23bc0bda60b58698ebc02d09d8514d1) Thanks [@hweej](https://github.com/hweej)! - Stop a focus ring appearing when a facet filter is clicked.

  The facet value rule used `:focus-within`, which matches mouse input too, so
  ticking a filter drew an outline around the whole row until focus moved
  elsewhere. It now uses `:has(:focus-visible)`, so the ring appears for keyboard
  navigation only.

- Updated dependencies [[`5937d89`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5937d8962dfd254cbff07652f2eed592b6e12ad9)]:
  - @cbioportal-cell-explorer/api-client@0.2.4

## 0.6.0

### Minor Changes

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

- [#304](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/304) [`32ed0f8`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/32ed0f8b9d548cf5d901b18bb32f474b3377bc70) Thanks [@hweej](https://github.com/hweej)! - Redesign the landing page around search, and bring the collection page with it.

  The dataset browser was an unbranded heading above three tabs. It is now a
  branded header band over a single searchable, sortable table — Dataset,
  Collection, Cells, Genes, Status — with two-line rows carrying each dataset's
  description, and each Collection cell linking through to that collection.

  Cell and gene counts come from the catalog itself: the API harvests each store's
  shape server-side and serves it on `/api/datasets`, so rows sort and the header's
  overview figures total up on first paint rather than after every store has
  answered. Pasted URLs have no catalog row, so they still read their counts from
  the reachability probe, which continues to run for status either way.

  The collection page gains the same treatment and surfaces the publication
  citation the API has always returned but nothing displayed.

  Content width is now one value, `min(100% - 96px, 1440px)`, replacing three
  different ones across the routes.

  Adds the official cBioPortal 2024 brand pack, uses its mark in the header, and
  rebuilds the favicon set from it — including a properly padded maskable variant,
  which the manifest previously pointed at an icon Android would have cropped.

  **Removes the Add URL control.** Previously saved `.zarr` URLs still load, still
  list, and can still be removed, but there is no longer a way to add one from the
  landing page. With no backend configured this leaves the page with nothing to
  open — the old "My URLs" tab was the only entry point in that configuration.

  `VITE_MOCK_CATALOG` seeds a sample catalog for frontend work without a backend;
  it is gated on `import.meta.env.DEV` and cannot reach a production build.

- [#304](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/304) [`3d9f6c7`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/3d9f6c7de8318541dc92b929eea20ac22587b2aa) Thanks [@hweej](https://github.com/hweej)! - Filter the dataset catalogue with a facet sidebar.

  Column filter dropdowns are replaced by a sidebar showing the whole filterable
  vocabulary at once, with a dataset count beside every value and a coverage line
  per facet (`Cell type · 41 of 57`) so sparse annotation is visible before it
  narrows anything. Values within a facet combine as OR, facets as AND, and
  "not annotated" is itself selectable so gaps can be found rather than silently
  excluded.

  Annotated and unannotated datasets get their own tabs, since a facet sidebar has
  nothing to offer a dataset that declares no values. Tabs appear only when both
  halves exist, so a catalogue with no facets is unchanged from before.

  Search, active tab and facet selections are held in the URL, so a filtered view
  is shareable and survives a reload.

  The collections chip row is removed — Collection is a facet now, and each row's
  Collection cell links through to that collection's page.

  Facets are not yet served by the backend: `DatasetMetadataResponse.obs_columns`
  carries column names but not values. `VITE_MOCK_FACETS` synthesises values over
  the real catalogue for development until it does.

### Patch Changes

- [#303](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/303) [`469c9d3`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/469c9d35aacf4b79d94385629d335764a2ca19e0) Thanks [@hweej](https://github.com/hweej)! - Add the reverse ("glyph") icon variant as static assets.

  A tile-less, transparent version of the Cell Explorer mark, served from `public/`
  under `icon-glyph-*` names. The SVG adapts to `prefers-color-scheme`; the PNGs are
  baked in the light palette.

  Nothing references these yet — they are available for use, not wired into `index.html`.

- [#301](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/301) [`efa6257`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/efa62578f1f65d9c623f89fa56858776eec82c4b) Thanks [@hweej](https://github.com/hweej)! - Replace the default Vite favicon with the Cell Explorer icon set.

  Adds an SVG favicon, a multi-resolution `favicon.ico` (16/32/48), PNGs at
  16/32/48/180/192/512, an apple-touch icon, and a web app manifest, and points
  `index.html` at them alongside a `theme-color`.

  Manifest paths are relative rather than absolute so they resolve under the
  GitHub Pages base path — files in `public/` are copied verbatim by Vite, so
  absolute paths there would 404 in production.

- Updated dependencies [[`d2a4dac`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/d2a4dac3742f9fe8d5c20bda442e619d57eff7fc), [`ef91f05`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/ef91f0582143de5a6b6934a604da2e3e7e552a0f)]:
  - @cbioportal-cell-explorer/api-client@0.2.3

## 0.5.3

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

- Updated dependencies [[`451f4c0`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/451f4c02e5b42d14ae7658e483b8eaa3b93d8fa3)]:
  - @cbioportal-cell-explorer/api-client@0.2.2

## 0.5.2

### Patch Changes

- [#293](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/293) [`99397aa`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/99397aaccb8dd2c259b640dc0d2d417ffdcda0b5) Thanks [@hweej](https://github.com/hweej)! - Color numeric obs columns as a continuous gradient. Selecting a numeric obs column (e.g. `percent.rb`, `nCount_RNA`) now renders a 3-color continuous scale with a range legend instead of forcing categorical encoding and warning "likely continuous." Genuine categorical columns are unchanged; the high-cardinality block message for string columns is reworded accordingly.

- [#291](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/291) [`1fa3a55`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/1fa3a55301710d2edc75be1912e7fe934048198a) Thanks [@hweej](https://github.com/hweej)! - Improve coloring by high-cardinality obs categories. Expand the categorical palette to 24 colors, fix a silent code-wrap that merged categories past 256 (codes are now Uint16, ceiling 65,535), and replace the hard 1000-value block with tiered behavior: color with a recycled palette (and an informational "colors repeat" note) up to 65,535 distinct values, block above that. The on-plot legend collapses to a compact summary above 500 categories instead of rendering every row.

## 0.5.1

### Patch Changes

- [#289](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/289) [`589b279`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/589b279f56aecb44b1c6286c280dcdc7446254bc) Thanks [@hweej](https://github.com/hweej)! - Fix intermittent failure applying a dataset's stored default view. `applyConfig` now treats a dataset as still-loading when its handle is open (`adata`) but obs columns haven't arrived yet — the async window after `openDataset` resolves but before `fetchEmbedding`'s background obs-columns fetch completes — so it waits for metadata instead of bailing with `metadata_unavailable`.

## 0.5.0

### Minor Changes

- [#287](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/287) [`a80a076`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/a80a076d62a2400b82cc8d49cee67fd16237c19e) Thanks [@hweej](https://github.com/hweej)! - Apply a dataset's stored default view on load. When a catalog dataset has a curator-set `default_view` (coloring, cluster labels, point rendering) and no explicit `?config=` link is present, highperformer now applies it via `applyConfig()`. The generated API client exposes the new `default_view` field on `DatasetResponse`.

### Patch Changes

- Updated dependencies [[`a80a076`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/a80a076d62a2400b82cc8d49cee67fd16237c19e), [`5c1e8a8`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/5c1e8a8ec5e97cab7c72d7337d16421f42d7b17f)]:
  - @cbioportal-cell-explorer/api-client@0.2.1
  - @cbioportal-cell-explorer/zarrstore@0.3.1

## 0.4.0

### Minor Changes

- [#264](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/264) [`1fb6a2d`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/1fb6a2d2736382e353d89b409b27bdfbc30e9c7c) Thanks [@hweej](https://github.com/hweej)! - Add cluster label overlay to the deck.gl scatterplot. A new "Show cluster
  labels" toggle in the color-by panel renders category names (e.g. cell
  types) at category centroids while in category color mode. The label
  overlay is highlight-aware — when a subset of categories is highlighted
  from the legend, only those labels render. Centroids are computed once
  per (embedding, obs column) in a worker and cached. Closes [#189](https://github.com/cBioPortal/cbioportal-cell-explorer/issues/189).

- [#268](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/268) [`cdc0e97`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/cdc0e9776582a4e4f13abadf80f10b601d7afbea) Thanks [@hweej](https://github.com/hweej)! - Render citation markers in assistant chat turns as clickable
  superscript links. The agent (cell-explorer-py#107) emits `[t:N]`
  markers where N is the 1-based ordinal of the tool call within the
  current turn; the frontend resolves each ordinal to the Nth
  `tool_start` entry in the trace and renders a numbered link.
  Clicking opens the WhyPanel (if collapsed) and flashes the matching
  tool row so users can see where a fact came from.

  Ordinals are used instead of raw `tool_use_id`s because models can't
  reliably reproduce 25-character random strings during free-form
  generation. Single-digit ordinals are within their working memory and
  the frontend's position-based lookup is deterministic — citations
  that appear always point to a real tool row. Out-of-range ordinals
  (if the model hallucinates one) render as inert grey labels.

- [#272](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/272) [`fcfe419`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/fcfe419de7a488d406ab3a6c116722d89c956056) Thanks [@hweej](https://github.com/hweej)! - Per-turn thumbs up/down on assistant chat messages. The strip lives
  next to the existing WhyPanel chip on each assistant bubble. Thumbs-up
  fires immediately with no follow-up; thumbs-down reveals an inline
  optional comment textarea. State is toggleable (click an active thumb
  to clear) and persists server-side via the new cell-explorer-py
  PUT/DELETE feedback endpoints. Reloading a thread shows each assistant
  message with the user's previous rating already applied.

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

- [#267](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/267) [`93ffe89`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/93ffe89b5e72ac6aeb114028c2639fbe662f476e) Thanks [@hweej](https://github.com/hweej)! - Add a "Why" panel under each assistant turn in the chat. The panel
  surfaces what the agent did — tool calls with their arguments and
  duration, UI actions, errors, and final token usage. Collapsed by
  default with a summary chip (`▼ Why · 2 tools · 3.2s`); auto-expands
  when the turn has an error (`⚠ Why · 2 tools (1 error) · 3.2s`).

  Internals: `ChatMessage` gained an optional `trace: TraceEntry[]` plus
  `usage`, `startedAt`, `endedAt`. The reducer appends to the trace as
  events arrive — `parts` still holds only the inline-rendered content.

  Implements cell-explorer-py#96 v1; depends on the matching backend PR
  that emits `args` on `tool_progress.started` and `duration_ms` on
  `tool_progress.ok` / `error`. Backend lands first; frontend is
  forward-compatible because the new fields are optional.

- [#246](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/246) [`9c4a005`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/9c4a0052f388788f4de1f1b8cab5de695e3118de) Thanks [@hweej](https://github.com/hweej)! - Add `null` as a reset sentinel for `colorBy` / `gene` / `category` /
  `pointSize` / `opacity` in AppConfig. Pairs with the upcoming
  `clear_color_by` and `clear_render_controls` agent tools.

  - `colorBy: null` → clears both color paths (calls `clearGene` +
    `clearObsColumn`); falls back to the default gray rendering.
  - `pointSize: null` / `opacity: null` → resets to the store defaults
    (0.5 / 0.5).
  - `gene: null` / `category: null` accepted by the schema for symmetry
    but currently no-op on their own (use `colorBy: null` to clear).

  `clear_viewport` deferred — `set_viewport` itself only takes effect at
  the next deck.gl mount (initialViewState is consumed once); a proper
  runtime viewport reset needs a separate frontend refactor.

- [#269](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/269) [`6f702d4`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/6f702d42e7bc89f6bae439e63b039689e2c4bc45) Thanks [@hweej](https://github.com/hweej)! - Decouple cluster-label rendering from color mode. Adds
  `categoryLabelsObsColumn` to the AppConfig schema and store so callers
  (postMessage, agent) can pick the obs column for cluster labels
  independent of color mode (e.g. label by `leiden` while coloring by
  gene expression). The ColorBySection toggle moves into its own
  subsection visible in both color modes, with a column picker beside
  it. The view-state snapshot now emits `showCategoryLabels` and
  `categoryLabelsObsColumn` so the agent can read current label state.

- [#251](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/251) [`b1addc2`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/b1addc2e88126a15b8379099d76dea9a15abeafc) Thanks [@hweej](https://github.com/hweej)! - Add `colorScaleName: 'viridis' | 'magma' | 'plasma' | 'inferno'` to AppConfig.
  Pairs with the upcoming `set_color_scale` agent tool. The enum matches the
  four scales already supported by `COLOR_SCALES` in the color buffer worker;
  applyConfig calls the existing `setColorScaleName` store action (rebuilds
  the color buffer only if currently in gene mode).

- [#244](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/244) [`baed4e7`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/baed4e7b9fa5f15950ba0e1553118c8df426214a) Thanks [@hweej](https://github.com/hweej)! - Add `filterByExpression: { gene, min?, max? }` to AppConfig. Selects cells
  whose `gene` expression falls within `[min, max]` (null bounds mean ±∞).
  Implemented as a new `ExpressionSelectionGroup` variant alongside the
  existing spatial / custom groups; participates in the same
  `selectionFilterBuffer` machinery (no new color buffer rebuild, no new
  deck.gl re-render paths).

  Cross-field rules in `applyConfig`:

  - At least one of `min` / `max` must be set
  - `min <= max` when both are set
  - `gene` accepts either a var index or a symbol (resolved via
    `geneLabelMap`, same as `gene` / `summaryGenes`)
  - Defaults `summaryContext` to `'selections'` unless the caller specified
    otherwise (parallels `filter`)

  `SelectionToolbar` renders an expression-filter chip (e.g. `"CD8A ≥ 2"`)
  that can be dismissed to clear the filter. Display mode is forced to
  `'hide'` on apply (same convention as ID-based filter).

- [#250](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/250) [`114b8ce`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/114b8ce1f41c9bdbd0350b906dbaeb55d1deb418) Thanks [@hweej](https://github.com/hweej)! - Add `fitViewportToSelection: boolean` to AppConfig. When true, applyConfig
  computes the bounding box of the currently selected cells (from
  `selectionFilterBuffer` × `embeddingData.positions`) and applies a viewport
  that fits them. No-op when no selection is active.

  Pairs with the upcoming `fit_viewport_to_selection` agent tool — the agent
  doesn't have access to embedding coordinates, so it can't compute the bbox
  itself; this lets the frontend do it.

- [#242](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/242) [`ec215db`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/ec215dbba78e4b6431dc96eb546c08a2f298b67c) Thanks [@hweej](https://github.com/hweej)! - Add `highlightedCategories: string[]` to AppConfig. Specifies a subset of the
  active category column's values that should render at full opacity while
  the rest fade to gray — the same effect produced by clicking swatches in the
  categorical legend, now expressible via URL config / applyConfig payloads.

  Requires `colorBy='category'` + `category` set in the same payload. Labels
  are matched against the loaded `categoryMap`; unknown labels yield a
  `field_value_invalid` error.

- [#281](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/281) [`9f488e2`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/9f488e25843b32b1b770cee5f09b22a4a711e271) Thanks [@hweej](https://github.com/hweej)! - Inline charts in chat. Tool results that include a `chart` hint (e.g.
  `top_expressed_genes`, `gene_panel_by_obs`) now render a compact chart
  directly beneath the matching tool pill in assistant bubbles. Clicking
  the chart opens it at full size in the existing ChartModal with a
  snapshot of the chart data plus a raw-data table tab. Unknown chart
  types are silently ignored so the backend can introduce new chart
  types without breaking older clients. Charts are live-only: they do
  not persist across thread reloads.

- [#263](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/263) [`c3ec729`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/c3ec72996b8783a94b841cfd7aaeeb389174556e) Thanks [@hweej](https://github.com/hweej)! - Right sidebar: default width bumped from 300 → 400; added 700 and 800
  as wider drag-snap points. Full snap list is now `[60, 300, 400, 550,
700, 800]`. The chat panel benefits most from the extra width.

- [#245](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/245) [`31e4055`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/31e40558a93c0257272fb862a9183ae464a12a36) Thanks [@hweej](https://github.com/hweej)! - Add `selectionDisplayMode: 'dim' | 'hide'` to AppConfig. Mirrors the
  SelectionToolbar dim/hide toggle. Applied AFTER filter phases so an
  explicit value overrides the `'hide'` default that `selectByIds` /
  `selectByExpression` set internally — letting URL configs (and the
  upcoming `set_selection_display_mode` agent tool) request "filter but
  keep context visible" in a single payload.

- [#265](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/265) [`37937f1`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/37937f11dc7a87781a623bf646a4b3471b5bba84) Thanks [@hweej](https://github.com/hweej)! - Add `showCategoryLabels: boolean` to the AppConfig schema. Wires the
  cluster-label overlay toggle into the embeddable/postMessage config
  surface so callers (including the future agent tool) can flip it
  remotely. Applied in Phase 1 alongside the other UI toggles — does
  not block on dataset metadata.

- [#247](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/247) [`096db94`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/096db9415806c0245caef801229856dbc924d344) Thanks [@hweej](https://github.com/hweej)! - Add summary panel removal semantics to AppConfig. Pairs with the
  upcoming `remove_summary_obs_column`, `remove_summary_gene`, and
  `clear_summary` agent tools.

  - New fields: `removeSummaryObsColumns: string[]?` and
    `removeSummaryGenes: string[]?` — call `removeSummaryObsColumn` /
    `removeSummaryGene` per name. Symbols resolve to var indices via
    `geneLabelMap`.
  - `summaryObsColumns: null` and `summaryGenes: null` are reset
    sentinels: clear the entire pinned list. (`string[]` retains the
    existing additive semantics.)
  - Unknown names in the remove arrays are a silent no-op (store filter
    doesn't match).

- [#239](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/239) [`6382d57`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/6382d572414eca2a11168ac182ad5f9bc6d9eaee) Thanks [@hweej](https://github.com/hweej)! - Refactors AppConfig contract: applyConfig returns typed ApplyResult,
  schema gains viewport / pointSize / opacity / summaryContext fields,
  implicit side effects become explicit defaults, errors surface as
  visible chat / loading / postMessage events instead of silent console
  warnings. Also adds `pnpm schema` script that emits
  `schema/app-config.schema.json` for cell-explorer-py codegen.

- [#252](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/252) [`f17f981`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/f17f981f3affb6cb500c8e17e4012253b8759d23) Thanks [@hweej](https://github.com/hweej)! - Chat client now sends a compact view-state snapshot with each turn request
  (`view_state` field on `POST /api/chat/<slug>/turns`). Lets the backend
  agent answer relative queries like "zoom in more" / "change to a different
  gene" without a separate tool call.

  Snapshot omits fields at their defaults; gene names resolve through
  `geneLabelMap` so the agent sees symbols (CD8A) rather than var indices.
  Filter / selection state is summarised (counts, not full ID lists).
  Typical payload: 50–150 tokens.

  Backend wiring follows in a cell-explorer-py PR — until then the field is
  silently ignored by the existing chat endpoint.

- [#249](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/249) [`3f4bc62`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/3f4bc6237579dac80c9805aa6a3113c688051872) Thanks [@hweej](https://github.com/hweej)! - Fix `set_viewport` to actually take effect at runtime. Previously deck.gl
  ignored `initialViewState` changes after the initial mount, so
  programmatic viewport overrides only applied on the next embedding switch.

  The fix uses deck.gl's prescribed pattern per the perf rule: a
  `viewportEpoch` counter signals View.tsx, which imperatively calls
  `deckRef.current.deck.setProps({ viewState })` on the underlying Deck
  instance. An `onViewStateChange` ref handler keeps deck.gl in sync on
  subsequent pan/zoom. No React state for viewState — no per-frame
  re-render cost.

  Also adds `viewport: null` as a reset-to-fit-to-view sentinel. Pairs with
  the upcoming `clear_viewport` agent tool in cell-explorer-py.

### Patch Changes

- [#270](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/270) [`8de7b57`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/8de7b57346baa7765294366128d899dfa0bd5612) Thanks [@hweej](https://github.com/hweej)! - Fix: `applyConfig` now loads the label column's obs data via
  `addSummaryObsColumn` when `categoryLabelsObsColumn` is set to a
  non-null string. Previously the Phase 1 spread set the field via
  `setState`, bypassing the store setter's side effect, so labels
  dispatched through `applyConfig` (e.g. the chat agent calling
  `set_category_labels(value=True, obs_column="leiden")`) silently
  failed to render because `summaryObsData.get(labelColumn)` was
  undefined. Adds a `field_value_invalid` error path when the column
  is missing from `obsColumnNames`.

- [#273](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/273) [`924dbfe`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/924dbfedb876518b9ff0f21cddf9587d09e32200) Thanks [@hweej](https://github.com/hweej)! - Fix `applyConfig` silently no-op'ing on filter-clear payloads. The chat
  agent's `clear_filter` tool emits `{filter: {obsColumn: "_none", ids: []}}`,
  but the prior guard required `ids.length > 0` so the payload was
  ignored — the agent would say "filter cleared!" while the filter
  stayed active. Empty `ids` now dispatches `clearCustomGroup`.

- [#243](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/243) [`efe330a`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/efe330a8131b31c015c246e384fb9c860f8ad4f6) Thanks [@hweej](https://github.com/hweej)! - Fix: `applyConfig` now accepts gene symbols (e.g. 'DAPL1') in addition to raw
  var indices (e.g. 'ENSG00000176566') for both `gene` and `summaryGenes`. When a
  gene label column is auto-detected, the resolved `geneLabelMap` is consulted to
  translate the symbol to the canonical var index before calling `selectGene` /
  `addSummaryGene` — matching what the sidebar UI already does internally and what
  the agent tool catalog emits.

  Previously, agent tool calls like `set_color_by_gene(gene='DAPL1')` against a
  Spectrum-style dataset failed `applyConfig` with `field_value_invalid` because
  `varNames` contains Ensembl IDs, not symbols.

- [#279](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/279) [`1671fa9`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/1671fa965cba8ca83d4513ff34aa13fbc7ef891a) Thanks [@hweej](https://github.com/hweej)! - Chat cancellation and streaming UX polish:

  - Replaces the browser-raw `"BodyStreamBuffer was aborted"` /
    `"signal is aborted without reason"` text with a friendly
    `"Cancelled"` message when the user clicks Stop. `useChatTurn`
    swallows AbortErrors it initiated itself and emits an `error`
    event with the clean message via `onEvent` instead of bubbling.
  - In-flight tool pills (`status: "started"`) are now moved to a
    terminal `"error"` state when the turn errors or cancels, so the
    pill stops spinning forever.
  - Adds a "Thinking…" indicator (small Spin + label) under the user's
    message while streaming, until the first text/tool arrives.
  - Adds a subtle pulse animation on in-flight tool pills so they
    read as actively working alongside the higher-level indicator.
  - Hardens the wire-message builder with `ensureAlternation` so
    hydrated threads whose last persisted message is a user role
    (possible if an older assistant turn errored before persisting)
    don't immediately 422 on the next submit. Inserts a synthetic
    `(interrupted)` assistant in the wire payload only — does not
    mutate stored history.

- [#259](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/259) [`70c89a3`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/70c89a3024fd6fa77d934a69a0623d41ded94479) Thanks [@hweej](https://github.com/hweej)! - Auto-submit suggestion chips in the chat empty state. Clicking a chip now
  sends the suggested prompt directly instead of populating the input field.
  Chips are disabled while a turn is streaming.

- [#262](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/262) [`a85c82c`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/a85c82c339b3dd64a87d4513115358a5f6439840) Thanks [@hweej](https://github.com/hweej)! - Fix chat input being pushed off-screen. `ConversationView`'s outer
  container used `height: 100%` while its parent `ChatPanel` was a flex
  column with a `ChatThreadHeader` sibling. The two children's heights
  summed to more than the parent's height, overflowing by the header's
  height and clipping the input row at the bottom. Switching the
  container to `flex: 1, minHeight: 0` makes it share space correctly
  with the header. Symptom became more obvious after the profiler bar
  close button ([#258](https://github.com/cBioPortal/cbioportal-cell-explorer/issues/258)) made the chat container taller.

- [#278](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/278) [`e6477e0`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/e6477e0933b42f0bdc4f59509c64012fe1a3c172) Thanks [@hweej](https://github.com/hweej)! - Fix: aborting a chat turn (especially mid-tool-call) no longer breaks
  the next turn with a `messages[N].role must be 'assistant'` validation
  error. The reducer's `error` case now finalizes the in-flight assistant
  message onto `state.history` (instead of leaving it in `state.current`),
  preserving the user/assistant alternation that the wire protocol
  requires. When abort happens before any text streamed, a synthetic
  `(interrupted)` text part is prepended so the wire content is non-empty
  (Anthropic-style APIs reject empty assistant content). As a side
  benefit, multiple errors that fire across separate turns now render as
  separate bubbles instead of accumulating into one.

- [#261](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/261) [`8761104`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/876110495548fb4b0c0c9b035c5a7bfbf235967d) Thanks [@hweej](https://github.com/hweej)! - Inset the right-sidebar tab labels ("Summary" / "Chat") from the Sider's
  left border so they don't sit flush against the edge.

  This is a tactical fix on the `<Tabs>` element. See [#260](https://github.com/cBioPortal/cbioportal-cell-explorer/issues/260) for the broader
  refactor that would move the gutter responsibility to the Sider container
  and let child panels drop their redundant edge padding.

- [#283](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/283) [`a1862d0`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/a1862d00beb54fff7cec83600c1b0d10d97c5a04) Thanks [@hweej](https://github.com/hweej)! - Feedback comment Send button now disables when the textarea matches the saved
  comment, giving a clear visual signal that a thumbs-down comment was sent
  successfully. Typing more re-enables Send; clearing the textarea after a
  saved comment also re-enables (clearing is a legitimate "remove my comment"
  action).

- [#280](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/280) [`95aaf91`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/95aaf916ad2e361599295e881b117f7daad34d3d) Thanks [@hweej](https://github.com/hweej)! - Add a proactive token refresh timer. While a user is signed in, the app
  calls `POST /api/auth/refresh` every 4 minutes (well before the 5-minute
  access-cookie TTL) so chat requests always cross the boundary with a
  fresh cookie. Also fires once on `visibilitychange` to visible, in case
  the tab was suspended longer than the interval. Replaces the reactive
  refresh-on-401 path for normal usage — the rotation race and clock-skew
  edge cases no longer surface as `Session expired` mid-conversation.

- [#258](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/258) [`72a55cb`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/72a55cb1940290feafc89a9dd54df9e2d6004287) Thanks [@hweej](https://github.com/hweej)! - Profile bar close button now fully removes the bar from the layout
  instead of just hiding it. ProfileBar gained an `onHide` callback prop;
  when invoked, the parent unmounts ProfileBar AND drops the reserved
  bottom padding, so page content reflows into the freed area.
  Behaviour is still session-only — refresh brings the bar back.
- Updated dependencies [[`f691ec8`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/f691ec811223156f8e9aad4a27f9ef3ea737bc99), [`1b54449`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/1b54449ccbd34e84c43aa388089f7043a7f547c6), [`07e97e5`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/07e97e53d382aec2d34d67985b2d9923a2b59a5c), [`72a55cb`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/72a55cb1940290feafc89a9dd54df9e2d6004287), [`61fde5f`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/61fde5fa82857df655649e0b817558a6f6ab03b7)]:
  - @cbioportal-cell-explorer/api-client@0.2.0
  - @cbioportal-cell-explorer/profiler@0.2.0
  - @cbioportal-cell-explorer/zarrstore@0.3.0

## 0.3.0

### Minor Changes

- [#238](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/238) [`75e7b30`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/75e7b306da65806e65b18ec5de24091d87d84aa8) Thanks [@hweej](https://github.com/hweej)! - Add chat panel to the right sidebar. Wraps the existing Summary panel in antd Tabs so users can switch between `Summary` and `Chat`. The chat panel streams answers from the new `/api/chat/{slug}` backend (cell-explorer-py PR [#64](https://github.com/cBioPortal/cbioportal-cell-explorer/issues/64)), renders markdown including GFM tables, supports stop / retry / auto-scroll, and dispatches agent `ui_action` events into `applyConfig` so the agent can update the view (color, embedding, etc.). The Chat tab is hidden unless the backend reports `chat_enabled: true` (set when `ANTHROPIC_API_KEY` is configured).

- [#223](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/223) [`3b6a076`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/3b6a076ade457f6cea378fc546eb9f9fa98924f0) Thanks [@hweej](https://github.com/hweej)! - Add dataset catalog integration with credential minting for private zarr stores. ZarrStore.open() and AnnDataStore.open() accept optional overrides for auth headers. Home page shows tabbed Catalog/My URLs with status probing. UserAvatar component with popover sign-out. Support ?dataset=slug URL param and config serialization.

- [#221](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/221) [`f6e676a`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/f6e676af2a931f54a44cea33f043b63a79bed7fc) Thanks [@hweej](https://github.com/hweej)! - Add Keycloak auth support: typed API client with openapi-fetch, auth state in store, sign in/out UI in sidebar

### Patch Changes

- [#232](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/232) [`8e9b4c9`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/8e9b4c9b81c1bce0886b3e3e278b1c6354c55e2a) Thanks [@copilot-swe-agent](https://github.com/apps/copilot-swe-agent)! - Downgrade React to 18 to be closer to cBioPortal's React version

- Updated dependencies [[`75e7b30`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/75e7b306da65806e65b18ec5de24091d87d84aa8), [`3b6a076`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/3b6a076ade457f6cea378fc546eb9f9fa98924f0), [`f6e676a`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/f6e676af2a931f54a44cea33f043b63a79bed7fc)]:
  - @cbioportal-cell-explorer/api-client@0.1.0
  - @cbioportal-cell-explorer/zarrstore@0.2.0

## 0.2.1

### Patch Changes

- [#215](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/215) [`8e8bfb2`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/8e8bfb2a654ccb4cca770c6f2b2bacebb2989f66) Thanks [@hweej](https://github.com/hweej)! - Add backend detection via /api/info probe and display version info in branding header popover

- [#199](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/199) [`be630ec`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/be630ec34edd4ac32f03896819cf0c8cbf3db781) Thanks [@hweej](https://github.com/hweej)! - Show custom group IDs in the venn diagram click popover with a truncated list (first 20) and a "Manage IDs" link to open the full modal

## 0.2.0

### Minor Changes

- [#196](https://github.com/cBioPortal/cbioportal-cell-explorer/pull/196) [`a4c2de0`](https://github.com/cBioPortal/cbioportal-cell-explorer/commit/a4c2de0e602c64021c14f8293e14a292f5a94dab) Thanks [@hweej](https://github.com/hweej)! - Add embedded mode support with config query param and postMessage transport

  - `?config={...}` query parameter for setting initial view state (dataset, embedding, color mapping, custom group filter, summary panel, UI toggles)
  - PostMessage listener for runtime config updates from a parent iframe (gated by `VITE_ENABLE_POSTMESSAGE` and `VITE_POSTMESSAGE_ORIGIN` env vars)
  - First message applies full config; subsequent same-URL messages update filter only (optimized for cBioPortal patient/sample ID list changes)
  - Shareable link popover with "Share dataset" and "Share current view" options
  - Dataset load error screen with retry support
  - UI visibility toggles: `showHeader`, `showLeftSidebar`, `showRightSidebar`, `showDatasetDropdown`
