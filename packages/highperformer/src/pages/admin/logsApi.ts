import { api } from '../../api'
import { fail } from './usersApi'

export type LogFilters = {
  level?: string
  kind?: string
  user_id?: string
  ds?: string
  route?: string
  status_class?: '4xx' | '5xx'
  q?: string
}

export type LogRecord = {
  t: string
  lvl?: string
  kind?: string
  log?: string
  msg?: string
  pod?: string
  req?: string
  user_id?: string
  ds?: string
  method?: string
  route?: string
  status?: number
  ms?: number
  reason?: string
  trace?: string
  exc?: string
  [extra: string]: unknown
}

function clean(filters: LogFilters): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(filters)) if (v) out[k] = v
  return out
}

export async function recentLogs(filters: LogFilters, before?: string | null, limit = 500) {
  const { data, error, response } = await api.GET('/api/admin/logs', {
    params: { query: { ...clean(filters), limit, ...(before ? { before } : {}) } },
  })
  if (!response?.ok || !data) fail(error, response)
  return data as {
    records: LogRecord[]
    source: string | null
    source_note: string | null
    next_cursor: string | null
    oldest: string | null
    searched_to: string | null
  }
}

export function openLogStream(
  filters: LogFilters,
  onRecord: (r: LogRecord) => void,
  onError: () => void,
): () => void {
  const qs = new URLSearchParams(clean(filters)).toString()
  const es = new EventSource(`/api/admin/logs/stream${qs ? `?${qs}` : ''}`, { withCredentials: true })
  es.onmessage = (ev) => {
    try {
      onRecord(JSON.parse(ev.data) as LogRecord)
    } catch {
      // ignore malformed event
    }
  }
  es.onerror = () => {
    es.close()
    onError()
  }
  return () => es.close()
}
