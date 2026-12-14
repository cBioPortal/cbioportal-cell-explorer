/**
 * A dataset's saved profiling sessions: what the viewer's data calls cost
 * (time, requests, bytes, cache hits). Started as a copy of the standalone
 * profiler page (/profile, packages/profiler); its charts and session storage
 * are reused from that package, so this tab and any future app-wide profiler
 * share one set of charts.
 */
import { useState, useMemo, useRef } from "react";
import { Table, Tag, Button, Card, Space, Typography, Popconfirm, Statistic, Row, Col, Input, message } from "antd";
import { DeleteOutlined, ClearOutlined, SearchOutlined, DownloadOutlined, UploadOutlined, ExportOutlined } from "@ant-design/icons";
import {
  getProfileHistory,
  removeProfileSession,
  importProfileHistory,
  MethodBreakdownChart,
  CacheEfficiencyChart,
  BytesByMethodChart,
  RequestsByMethodChart,
  BytesVsDurationChart,
  SessionWaterfallChart,
  type ProfileEntry,
  type ProfileSession,
} from "@cbioportal-cell-explorer/profiler";
import { formatBytes } from "../../../utils/shardIndex";
import type { AdminStore } from "../storesApi";
import type { AdminDataset } from "../types";

const { Text } = Typography;

/** Whether a saved session was recorded on this dataset's store (public URL, proxy or signed CDN alike). */
export function sessionIsFor(session: ProfileSession, datasetPath: string): boolean {
  const want = "/" + datasetPath.replace(/^\/+|\/+$/g, "");
  try {
    return decodeURIComponent(new URL(session.url).pathname).replace(/\/+$/, "").endsWith(want);
  } catch {
    return false;
  }
}

/** A session's identity in storage (sessions have no id; this pair is what import de-duplicates on). */
const sameSession = (a: ProfileSession, b: ProfileSession) => a.timestamp === b.timestamp && a.url === b.url;

function removeSession(session: ProfileSession): void {
  const i = getProfileHistory().findIndex((s) => sameSession(s, session));
  if (i >= 0) removeProfileSession(i);
}

function downloadSessions(sessions: ProfileSession[], slug: string): void {
  const blob = new Blob([JSON.stringify(sessions, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `czl-profile-${slug}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatShapeLocale(shape: number[] | undefined | null): string {
  if (!shape || shape.length === 0) return "-";
  return shape.map((d) => d.toLocaleString()).join(" \u00d7 ");
}

interface MethodSummary {
  method: string;
  calls: number;
  cacheMisses: number;
  totalRequests: number;
  totalBytes: number;
  totalDuration: number;
  arrayShape: number[] | null;
  chunkShape: number[] | null;
  dtype: string | null;
  sharded: boolean | null;
}

function buildMethodSummary(entries: ProfileEntry[]): MethodSummary[] {
  const byMethod: Record<string, MethodSummary> = {};
  for (const e of entries) {
    if (!byMethod[e.method]) {
      byMethod[e.method] = {
        method: e.method,
        calls: 0,
        cacheMisses: 0,
        totalRequests: 0,
        totalBytes: 0,
        totalDuration: 0,
        arrayShape: null,
        chunkShape: null,
        dtype: null,
        sharded: null,
      };
    }
    const m = byMethod[e.method];
    m.calls++;
    if (!e.cacheHit) m.cacheMisses++;
    m.totalRequests += e.fetches?.requests ?? 0;
    m.totalBytes += e.fetches?.bytes ?? 0;
    m.totalDuration += e.duration;
    if (e.chunks && !m.arrayShape) {
      m.arrayShape = e.chunks.arrayShape;
      m.chunkShape = e.chunks.chunkShape;
      m.dtype = e.chunks.dtype;
      m.sharded = e.chunks.sharded;
    }
  }
  return Object.values(byMethod);
}

const methodSummaryColumns = [
  { title: "Method", dataIndex: "method", key: "method", width: 130 },
  {
    title: "Storage",
    key: "storage",
    width: 90,
    render: (_: unknown, r: MethodSummary) =>
      r.sharded != null ? (
        <Tag color={r.sharded ? "purple" : "blue"}>{r.sharded ? "Sharded" : "Chunked"}</Tag>
      ) : (
        <Text type="secondary">-</Text>
      ),
  },
  {
    title: "Array Shape",
    key: "arrayShape",
    width: 140,
    render: (_: unknown, r: MethodSummary) => r.arrayShape ? formatShapeLocale(r.arrayShape) : <Text type="secondary">-</Text>,
  },
  {
    title: "Chunk Shape",
    key: "chunkShape",
    width: 140,
    render: (_: unknown, r: MethodSummary) => r.chunkShape ? formatShapeLocale(r.chunkShape) : <Text type="secondary">-</Text>,
  },
  {
    title: "dtype",
    key: "dtype",
    width: 80,
    render: (_: unknown, r: MethodSummary) => r.dtype || <Text type="secondary">-</Text>,
  },
  {
    title: "Calls",
    dataIndex: "calls",
    key: "calls",
    width: 70,
    sorter: (a: MethodSummary, b: MethodSummary) => a.calls - b.calls,
  },
  {
    title: "Fetches",
    dataIndex: "totalRequests",
    key: "totalRequests",
    width: 80,
    sorter: (a: MethodSummary, b: MethodSummary) => a.totalRequests - b.totalRequests,
  },
  {
    title: "Avg / Call",
    key: "avgReqPerCall",
    width: 90,
    render: (_: unknown, r: MethodSummary) => r.cacheMisses > 0 ? (r.totalRequests / r.cacheMisses).toFixed(1) : "-",
  },
  {
    title: "Total Bytes",
    dataIndex: "totalBytes",
    key: "totalBytes",
    width: 100,
    render: (b: number) => formatBytes(b),
    sorter: (a: MethodSummary, b: MethodSummary) => a.totalBytes - b.totalBytes,
  },
  {
    title: "Avg Bytes / Fetch",
    key: "avgBytesPerReq",
    width: 120,
    render: (_: unknown, r: MethodSummary) => r.totalRequests > 0 ? formatBytes(Math.round(r.totalBytes / r.totalRequests)) : "-",
  },
  {
    title: "Total Time",
    dataIndex: "totalDuration",
    key: "totalDuration",
    width: 100,
    render: (ms: number) => `${ms.toFixed(1)} ms`,
    sorter: (a: MethodSummary, b: MethodSummary) => a.totalDuration - b.totalDuration,
  },
];

function keySearchFilter() {
  return {
    filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }: {
      setSelectedKeys: (keys: React.Key[]) => void;
      selectedKeys: React.Key[];
      confirm: () => void;
      clearFilters?: () => void;
    }) => (
      <div style={{ padding: 8 }}>
        <Input
          placeholder="Search key…"
          value={selectedKeys[0]}
          onChange={(e) => setSelectedKeys(e.target.value ? [e.target.value] : [])}
          onPressEnter={() => confirm()}
          style={{ width: 200, marginBottom: 8, display: "block" }}
          size="small"
        />
        <Space>
          <Button type="primary" onClick={() => confirm()} icon={<SearchOutlined />} size="small" style={{ width: 90 }}>
            Search
          </Button>
          <Button onClick={() => { clearFilters?.(); confirm(); }} size="small" style={{ width: 90 }}>
            Reset
          </Button>
        </Space>
      </div>
    ),
    filterIcon: (filtered: boolean) => <SearchOutlined style={{ color: filtered ? "#1677ff" : undefined }} />,
    onFilter: (value: unknown, record: ProfileEntry) => {
      const v = String(value).toLowerCase();
      return record.key.toLowerCase().includes(v) || (record.label?.toLowerCase().includes(v) ?? false);
    },
  };
}

function buildEntryColumns(entries: ProfileEntry[]) {
  const methods = [...new Set(entries.map((e) => e.method))].sort();
  return [
    { title: "#", dataIndex: "id", key: "id", width: 50 },
    {
      title: "Method",
      dataIndex: "method",
      key: "method",
      width: 120,
      filters: methods.map((m) => ({ text: m, value: m })),
      onFilter: (value: unknown, record: ProfileEntry) => record.method === value,
    },
    {
      title: "Key",
      dataIndex: "key",
      key: "key",
      ellipsis: true,
      ...keySearchFilter(),
      render: (key: string, record: ProfileEntry) =>
        record.label ? (
          <span>
            {key} <Text type="secondary" style={{ fontSize: 11 }}>({record.label})</Text>
          </span>
        ) : (
          key
        ),
    },
    {
      title: "Status",
      key: "status",
      width: 90,
      filters: [
        { text: "HIT", value: "hit" },
        { text: "MISS", value: "miss" },
        { text: "ABORTED", value: "aborted" },
      ],
      onFilter: (value: unknown, record: ProfileEntry) => {
        if (value === "aborted") return !!record.aborted;
        if (value === "hit") return record.cacheHit && !record.aborted;
        return !record.cacheHit && !record.aborted;
      },
      render: (_: unknown, record: ProfileEntry) => {
        if (record.aborted) return <Tag color="orange">ABORTED</Tag>;
        return <Tag color={record.cacheHit ? "green" : "red"}>{record.cacheHit ? "HIT" : "MISS"}</Tag>;
      },
    },
    {
      title: "Storage",
      key: "storage",
      width: 90,
      filters: [
        { text: "Sharded", value: "sharded" },
        { text: "Chunked", value: "chunked" },
      ],
      onFilter: (value: unknown, record: ProfileEntry) => {
        if (!record.chunks) return false;
        return value === "sharded" ? record.chunks.sharded : !record.chunks.sharded;
      },
      render: (_: unknown, r: ProfileEntry) =>
        r.chunks ? (
          <Tag color={r.chunks.sharded ? "purple" : "blue"}>
            {r.chunks.sharded ? "Shard" : "Chunk"}
          </Tag>
        ) : null,
    },
    {
      title: "Chunk Shape",
      key: "chunkShape",
      width: 130,
      render: (_: unknown, r: ProfileEntry) => r.chunks ? formatShapeLocale(r.chunks.chunkShape) : <Text type="secondary">-</Text>,
    },
    {
      title: "Requests",
      key: "requests",
      width: 80,
      render: (_: unknown, r: ProfileEntry) => r.fetches?.requests ?? <Text type="secondary">-</Text>,
      sorter: (a: ProfileEntry, b: ProfileEntry) => (a.fetches?.requests ?? 0) - (b.fetches?.requests ?? 0),
    },
    {
      title: "Bytes",
      key: "bytes",
      width: 90,
      render: (_: unknown, r: ProfileEntry) => r.fetches ? formatBytes(r.fetches.bytes) : <Text type="secondary">-</Text>,
      sorter: (a: ProfileEntry, b: ProfileEntry) => (a.fetches?.bytes ?? 0) - (b.fetches?.bytes ?? 0),
    },
    {
      title: "Duration",
      dataIndex: "duration",
      key: "duration",
      width: 100,
      render: (ms: number) => `${ms.toFixed(1)} ms`,
      sorter: (a: ProfileEntry, b: ProfileEntry) => a.duration - b.duration,
    },
  ];
}

function SummaryStats({ history }: { history: ProfileSession[] }) {
  const stats = useMemo(() => {
    let totalQueries = 0;
    let totalHits = 0;
    let slowestQuery = 0;
    let totalBytes = 0;

    for (const session of history) {
      for (const e of session.entries) {
        totalQueries++;
        if (e.cacheHit) totalHits++;
        if (e.duration > slowestQuery) slowestQuery = e.duration;
        totalBytes += e.fetches?.bytes ?? 0;
      }
    }

    const avgHitRate = totalQueries > 0 ? ((totalHits / totalQueries) * 100).toFixed(1) : 0;

    return { totalSessions: history.length, totalQueries, avgHitRate, slowestQuery, totalBytes };
  }, [history]);

  return (
    <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
      <Col flex="1 1 160px">
        <Card size="small">
          <Statistic title="Sessions" value={stats.totalSessions} />
        </Card>
      </Col>
      <Col flex="1 1 160px">
        <Card size="small">
          <Statistic title="Queries" value={stats.totalQueries} />
        </Card>
      </Col>
      <Col flex="1 1 160px">
        <Card size="small">
          <Statistic title="Cache hit rate" value={stats.avgHitRate} suffix="%" />
        </Card>
      </Col>
      <Col flex="1 1 160px">
        <Card size="small">
          <Statistic title="Slowest query" value={stats.slowestQuery.toFixed(1)} suffix="ms" />
        </Card>
      </Col>
      <Col flex="1 1 160px">
        <Card size="small">
          <Statistic title="Transferred" value={formatBytes(stats.totalBytes)} />
        </Card>
      </Col>
    </Row>
  );
}

function Charts({ history }: { history: ProfileSession[] }) {
  const sessions = useMemo(() => {
    const counts: Record<string, number> = {};
    return history.map((s, i) => {
      // Every session here is the same dataset, so tell them apart by when they were recorded.
      const base = s.timestamp
        ? new Date(s.timestamp).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
        : `Session ${i + 1}`;
      counts[base] = (counts[base] || 0) + 1;
      const label = counts[base] > 1 ? `${base} (${counts[base]})` : base;
      return { label, entries: s.entries };
    });
  }, [history]);

  return (
    <Row gutter={[24, 16]} style={{ marginBottom: 24 }}>
      <Col xs={24} xl={12}>
        <Card size="small" styles={{ body: { overflowX: "auto" } }} title="Duration by method">
          <MethodBreakdownChart sessions={sessions} width={440} />
        </Card>
      </Col>
      <Col xs={24} xl={12}>
        <Card size="small" styles={{ body: { overflowX: "auto" } }} title="Cache efficiency">
          <CacheEfficiencyChart sessions={sessions} width={440} />
        </Card>
      </Col>
    </Row>
  );
}

function SessionDetail({ record }: { record: ProfileSession }) {
  const methodRows = useMemo(() => buildMethodSummary(record.entries), [record.entries]);
  const entryColumns = useMemo(() => buildEntryColumns(record.entries), [record.entries]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Row 1: three charts side by side */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={8}>
          <Card size="small" styles={{ body: { overflowX: "auto" } }} title="Bytes by method">
            <BytesByMethodChart entries={record.entries} width={320} />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card size="small" styles={{ body: { overflowX: "auto" } }} title="Requests by method">
            <RequestsByMethodChart entries={record.entries} width={320} />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card size="small" styles={{ body: { overflowX: "auto" } }} title="Bytes vs duration">
            <BytesVsDurationChart entries={record.entries} width={320} />
          </Card>
        </Col>
      </Row>

      {/* Row 2: full-width waterfall */}
      <Card size="small" styles={{ body: { overflowX: "auto" } }} title="Session timeline">
        <SessionWaterfallChart entries={record.entries} width={1000} />
      </Card>

      <div>
        <Text strong style={{ fontSize: 12, display: "block", marginBottom: 8 }}>
          By method
        </Text>
        <Table
          size="small"
          dataSource={methodRows}
          columns={methodSummaryColumns}
          rowKey="method"
          pagination={false}
        />
      </div>
      <div>
        <Text strong style={{ fontSize: 12, display: "block", marginBottom: 8 }}>
          All queries
        </Text>
        <Table
          size="small"
          dataSource={record.entries}
          columns={entryColumns}
          rowKey="id"
          pagination={{ defaultPageSize: 25, showSizeChanger: true }}
        />
      </div>
    </div>
  );
}

interface Props {
  dataset: AdminDataset;
  /** Sessions are filtered to this store's path. */
  store: AdminStore;
}

export default function PerformanceTab({ dataset, store }: Props) {
  const [all, setAll] = useState(() => getProfileHistory());
  const history = useMemo(() => all.filter((s) => sessionIsFor(s, store.path)), [all, store.path]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const refresh = () => setAll(getProfileHistory());

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await importProfileHistory(file);
    if (result.success) {
      refresh();
      message.success(`Imported ${result.count} new session${result.count !== 1 ? "s" : ""}`);
    } else {
      message.error(result.error);
    }
    e.target.value = "";
  };

  const handleRemove = (session: ProfileSession) => {
    removeSession(session);
    refresh();
  };

  const handleClear = () => {
    for (const session of history) removeSession(session);
    refresh();
  };

  const sessionColumns = [
    {
      title: "Host",
      dataIndex: "url",
      key: "host",
      width: 160,
      render: (url: string) => {
        try { return new URL(url).host; } catch { return "-"; }
      },
    },
    {
      title: "Date",
      dataIndex: "timestamp",
      key: "timestamp",
      render: (ts: number) => new Date(ts).toLocaleString(),
      sorter: (a: ProfileSession, b: ProfileSession) => a.timestamp - b.timestamp,
      defaultSortOrder: "descend" as const,
    },
    {
      title: "Queries",
      key: "queries",
      width: 80,
      render: (_: unknown, r: ProfileSession) => r.entries.length,
    },
    {
      title: "Total time",
      key: "totalTime",
      width: 110,
      render: (_: unknown, r: ProfileSession) => `${r.entries.reduce((s, e) => s + e.duration, 0).toFixed(1)} ms`,
      sorter: (a: ProfileSession, b: ProfileSession) =>
        a.entries.reduce((s, e) => s + e.duration, 0) -
        b.entries.reduce((s, e) => s + e.duration, 0),
    },
    {
      title: "Transferred",
      key: "totalBytes",
      width: 110,
      render: (_: unknown, r: ProfileSession) => formatBytes(r.entries.reduce((s, e) => s + (e.fetches?.bytes ?? 0), 0)),
      sorter: (a: ProfileSession, b: ProfileSession) =>
        a.entries.reduce((s, e) => s + (e.fetches?.bytes ?? 0), 0) -
        b.entries.reduce((s, e) => s + (e.fetches?.bytes ?? 0), 0),
    },
    {
      title: "Cache hits",
      key: "hitRate",
      width: 90,
      render: (_: unknown, r: ProfileSession) => {
        const hits = r.entries.filter((e) => e.cacheHit).length;
        return r.entries.length > 0 ? `${((hits / r.entries.length) * 100).toFixed(0)}%` : "-";
      },
    },
    {
      title: "",
      key: "actions",
      width: 50,
      render: (_: unknown, r: ProfileSession) => (
        <Button
          type="text"
          danger
          size="small"
          aria-label="Delete session"
          icon={<DeleteOutlined />}
          onClick={() => handleRemove(r)}
        />
      ),
    },
  ];

  const viewerLink = `/view?dataset=${encodeURIComponent(dataset.slug)}&profile=1`;

  return (
    <div data-testid="performance-tab">
      <input
        type="file"
        accept=".json"
        ref={fileInputRef}
        style={{ display: "none" }}
        onChange={handleImport}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <Text type="secondary">
          Sessions recorded in this browser while using the viewer on this dataset.
        </Text>
        <Space wrap>
          <Button type="primary" icon={<ExportOutlined />} href={viewerLink} target="_blank">
            Open in viewer with profiling
          </Button>
          <Button
            icon={<DownloadOutlined />}
            disabled={history.length === 0}
            onClick={() => downloadSessions(history, dataset.slug)}
          >
            Download
          </Button>
          <Button icon={<UploadOutlined />} onClick={() => fileInputRef.current?.click()}>
            Import
          </Button>
          {history.length > 0 && (
            <Popconfirm title="Delete this dataset's saved sessions from this browser?" onConfirm={handleClear}>
              <Button icon={<ClearOutlined />} danger>Clear</Button>
            </Popconfirm>
          )}
        </Space>
      </div>
      {history.length === 0 ? (
        <Card>
          <Text type="secondary">
            No sessions saved for this dataset in this browser. Open it in the viewer with profiling, use it as usual,
            then press Save in the profile bar at the bottom. Saved sessions appear here.
          </Text>
        </Card>
      ) : (
        <>
          <SummaryStats history={history} />
          <Charts history={history} />
          <Table
            size="small"
            dataSource={history.map((s) => ({ ...s, key: `${s.timestamp}:${s.url}` }))}
            columns={sessionColumns}
            pagination={false}
            expandable={{
              expandedRowRender: (record) => <SessionDetail record={record} />,
            }}
          />
        </>
      )}
    </div>
  );
}
