import * as zarr from "zarrita";
import type { Readable } from "zarrita";
import { maskBytes, toStringArray } from "./decoders";

type ZarrGroup = zarr.Group<Readable>;
type ZarrArray = zarr.Array<zarr.DataType, Readable>;

/** One decoded value: missing is null; a categorical code with no category keeps its code. */
export type CellValue = string | number | boolean | bigint | null | { outOfRange: number };

/** Opens arrays and groups by path within a store (ZarrStore satisfies this). */
export interface RowsOpener {
  openArray(path: string): Promise<ZarrArray>;
  openGroup(path: string): Promise<ZarrGroup>;
}

/** A page of rows from an array or an encoded column. */
export interface RowsPage {
  kind: "array" | "categorical" | "nullable-integer" | "nullable-boolean" | "nullable-string-array";
  /** First row shown, after clamping. */
  start: number;
  /** rows[i][column]; a 1-D array has one column. */
  rows: CellValue[][];
  totalRows: number;
  /** 1 for a 1-D array. */
  totalColumns: number;
  /** Categorical only, to pass back for the next page. */
  categories?: string[];
}

interface RowsOptions {
  signal?: AbortSignal;
  /** Columns read from a 2-D array; default 50. */
  maxColumns?: number;
  /** A categorical's categories, when an earlier page already read them. */
  categories?: string[];
}

const NULLABLE = ["nullable-integer", "nullable-boolean", "nullable-string-array"] as const;
type NullableKind = (typeof NULLABLE)[number];

function getOpts(signal?: AbortSignal) {
  return signal ? { opts: { signal } } : {};
}

/** Plain JS values from a chunk's data: strings decoded, bools as booleans, BigInts kept exact. */
function values(arr: ZarrArray, data: zarr.TypedArray<zarr.DataType> | string[]): CellValue[] {
  if (arr.dtype === "bool") return Array.from(maskBytes(data), (b) => b !== 0);
  if (Array.isArray(data) || typeof (data as unknown as Record<number, unknown>)[0] === "string")
    return toStringArray(data);
  return Array.from(data as ArrayLike<number | bigint>);
}

/** Open a path as an array, else as a group. */
async function openNode(
  opener: RowsOpener,
  path: string,
): Promise<{ array: ZarrArray; group?: undefined } | { group: ZarrGroup; array?: undefined }> {
  try {
    return { array: await opener.openArray(path) };
  } catch {
    return { group: await opener.openGroup(path) };
  }
}

function clamp(start: number, end: number, total: number): [number, number] {
  const s = Math.max(0, Math.min(start, total));
  return [s, Math.max(s, Math.min(end, total))];
}

async function arrayRows(arr: ZarrArray, start: number, end: number, opts: RowsOptions): Promise<RowsPage> {
  const totalRows = arr.shape[0] ?? 0;
  const [s, e] = clamp(start, end, totalRows);
  if (arr.shape.length === 2) {
    const totalColumns = arr.shape[1];
    const ncols = Math.min(opts.maxColumns ?? 50, totalColumns);
    const rows: CellValue[][] = [];
    if (e > s && ncols > 0) {
      const chunk = await zarr.get(arr, [zarr.slice(s, e), zarr.slice(0, ncols)], getOpts(opts.signal));
      const flat = values(arr, chunk.data as zarr.TypedArray<zarr.DataType>);
      const [rowStride, colStride] = chunk.stride;
      for (let i = 0; i < e - s; i++) {
        const row: CellValue[] = [];
        for (let j = 0; j < ncols; j++) row.push(flat[i * rowStride + j * colStride]);
        rows.push(row);
      }
    }
    return { kind: "array", start: s, rows, totalRows, totalColumns };
  }
  if (arr.shape.length !== 1) throw new Error(`Not a 1-D or 2-D array (shape ${JSON.stringify(arr.shape)})`);
  const rows =
    e > s
      ? values(arr, (await zarr.get(arr, [zarr.slice(s, e)], getOpts(opts.signal))).data as zarr.TypedArray<zarr.DataType>).map(
          (v) => [v],
        )
      : [];
  return { kind: "array", start: s, rows, totalRows, totalColumns: 1 };
}

async function categoricalRows(
  opener: RowsOpener,
  path: string,
  start: number,
  end: number,
  opts: RowsOptions,
): Promise<RowsPage> {
  const codesArr = await opener.openArray(`${path}/codes`);
  let categories = opts.categories;
  if (!categories) {
    const catArr = await opener.openArray(`${path}/categories`);
    const cats = await zarr.get(catArr, null, getOpts(opts.signal));
    categories = values(catArr, cats.data as zarr.TypedArray<zarr.DataType>).map((c) => String(c));
  }
  const totalRows = codesArr.shape[0] ?? 0;
  const [s, e] = clamp(start, end, totalRows);
  const codes =
    e > s ? Array.from((await zarr.get(codesArr, [zarr.slice(s, e)], getOpts(opts.signal))).data as ArrayLike<number>) : [];
  const labels = categories;
  const rows = codes.map((c): CellValue[] => [
    c < 0 ? null : c < labels.length ? labels[c] : { outOfRange: Number(c) },
  ]);
  return { kind: "categorical", start: s, rows, totalRows, totalColumns: 1, categories };
}

async function nullableRows(
  opener: RowsOpener,
  path: string,
  kind: NullableKind,
  start: number,
  end: number,
  opts: RowsOptions,
): Promise<RowsPage> {
  const [valuesArr, maskArr] = await Promise.all([
    opener.openArray(`${path}/values`),
    opener.openArray(`${path}/mask`),
  ]);
  const totalRows = valuesArr.shape[0] ?? 0;
  const [s, e] = clamp(start, end, totalRows);
  if (e <= s) return { kind, start: s, rows: [], totalRows, totalColumns: 1 };
  const [v, m] = await Promise.all([
    zarr.get(valuesArr, [zarr.slice(s, e)], getOpts(opts.signal)),
    zarr.get(maskArr, [zarr.slice(s, e)], getOpts(opts.signal)),
  ]);
  const vals = values(valuesArr, v.data as zarr.TypedArray<zarr.DataType>);
  const mask = maskBytes(m.data as zarr.TypedArray<zarr.DataType>);
  const rows = vals.map((x, i): CellValue[] => [mask[i] ? null : x]);
  return { kind, start: s, rows, totalRows, totalColumns: 1 };
}

/**
 * Rows [start, end) of an array or an encoded column (categorical, nullable-*), decoded the way
 * the viewer decodes them. Reads only the chunks covering those rows (plus a categorical's
 * categories, unless given). A 2-D array returns its first `maxColumns` (default 50) columns.
 */
export async function readRows(
  opener: RowsOpener,
  path: string,
  start: number,
  end: number,
  opts: RowsOptions = {},
): Promise<RowsPage> {
  const node = await openNode(opener, path);
  if (node.array) return arrayRows(node.array, start, end, opts);
  const encoding = node.group.attrs?.["encoding-type"] as string | undefined;
  if (encoding === "categorical") return categoricalRows(opener, path, start, end, opts);
  if (encoding && (NULLABLE as readonly string[]).includes(encoding))
    return nullableRows(opener, path, encoding as NullableKind, start, end, opts);
  if (!encoding) {
    // Like the viewer: a group without an encoding-type that has codes + categories is categorical
    try {
      return await categoricalRows(opener, path, start, end, opts);
    } catch {
      // not categorical; fall through
    }
  }
  throw new Error(`Not an array or an encoded column: ${path}`);
}

/** The value of a 0-d array. */
export async function readScalar(opener: RowsOpener, path: string, signal?: AbortSignal): Promise<CellValue> {
  const arr = await opener.openArray(path);
  // zarrita's get() on a 0-d array returns the fill value without reading the chunk; read it directly
  const chunk = await arr.getChunk([], signal ? { signal } : undefined);
  return values(arr, chunk.data as zarr.TypedArray<zarr.DataType>)[0] ?? null;
}
