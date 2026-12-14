---
'@cbioportal-cell-explorer/highperformer': minor
'@cbioportal-cell-explorer/api-client': minor
---

Admin Logs page: browse recent server logs newest first, filter by level, kind, user, dataset, status or text (users are shown by email, with their name and id on hover), follow new lines live, load older lines (it keeps searching through empty pages and says how far back it looked), choose which columns show (User and Dataset start hidden), and open a record to see its full JSON, traceback and links to the user and dataset. API error messages now end with a request ref (from the server's X-Request-ID) so a report can be matched to its log lines.
