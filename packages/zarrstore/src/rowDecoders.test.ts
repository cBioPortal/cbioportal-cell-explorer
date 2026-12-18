import { describe, expect, it } from "vitest";
import * as zarr from "zarrita";
import { readRows, readScalar, type RowsOpener } from "./rowDecoders";

type Root = zarr.Location<Map<string, Uint8Array>>;

function memoryOpener(root: Root): RowsOpener {
  return {
    openArray: (path) => zarr.open(root.resolve(path), { kind: "array" }) as never,
    openGroup: (path) => zarr.open(root.resolve(path), { kind: "group" }) as never,
  };
}

function vlenUtf8(items: string[]): Uint8Array {
  const enc = items.map((x) => new TextEncoder().encode(x));
  const out = new Uint8Array(4 + enc.reduce((n, b) => n + 4 + b.length, 0));
  const view = new DataView(out.buffer);
  view.setUint32(0, items.length, true);
  let o = 4;
  for (const b of enc) {
    view.setUint32(o, b.length, true);
    out.set(b, o + 4);
    o += 4 + b.length;
  }
  return out;
}

async function array(
  root: Root,
  path: string,
  data_type: zarr.DataType,
  data: ArrayLike<unknown> & { length: number },
  shape: number[] = [data.length],
  chunk_shape: number[] = shape.map((n) => Math.max(1, Math.min(n, 64))),
) {
  if (data_type === "string") {
    // zarrita reads vlen-utf8 but can't write it: one chunk, encoded by hand
    const arr = await zarr.create(root.resolve(path), {
      shape, chunk_shape: shape, data_type, codecs: [{ name: "vlen-utf8", configuration: {} }],
    } as never);
    root.store.set(`/${path}/c/0`, vlenUtf8(Array.from(data as ArrayLike<string>)));
    return arr;
  }
  if (shape.length === 0) {
    // zarrita can't write a 0-d chunk: its single chunk "c", little-endian bytes
    const arr = await zarr.create(root.resolve(path), { shape, chunk_shape: [], data_type });
    root.store.set(`/${path}/c`, new Uint8Array(new Float64Array([Number(data[0])]).buffer));
    return arr;
  }
  const arr = await zarr.create(root.resolve(path), { shape, chunk_shape, data_type });
  const stride = shape.length === 2 ? [shape[1], 1] : [1];
  await zarr.set(arr, null, { data, shape, stride } as never);
  return arr;
}

async function group(root: Root, path: string, attributes: Record<string, unknown> = {}) {
  await zarr.create(root.resolve(path), { attributes });
}

function fresh(): Root {
  return zarr.root(new Map());
}

async function categorical(root: Root, codes: number[], categories: string[], attrs: Record<string, unknown>) {
  await group(root, "obs/ct", attrs);
  await array(root, "obs/ct/codes", "int8", new Int8Array(codes), [codes.length], [2]);
  await array(root, "obs/ct/categories", "string", categories);
}

describe("readRows", () => {
  it("reads only the requested rows of a 1-D array", async () => {
    const root = fresh();
    await array(root, "obs/n", "int32", Int32Array.from({ length: 230 }, (_, i) => i), [230], [64]);
    const page = await readRows(memoryOpener(root), "obs/n", 100, 200);
    expect(page.kind).toBe("array");
    expect(page.rows.length).toBe(100);
    expect(page.rows[0][0]).toBe(100);
    expect(page.rows[99][0]).toBe(199);
    expect(page.totalRows).toBe(230);
    expect(page.totalColumns).toBe(1);
  });

  it("clamps a page that runs past the end", async () => {
    const root = fresh();
    await array(root, "obs/n", "int32", Int32Array.from({ length: 230 }, (_, i) => i), [230], [64]);
    const page = await readRows(memoryOpener(root), "obs/n", 200, 300);
    expect(page.rows.length).toBe(30);
    expect(page.start).toBe(200);
  });

  it("keeps 64-bit integers exact", async () => {
    const root = fresh();
    await array(root, "obs/big", "int64", new BigInt64Array([9007199254740993n, 1n]));
    const page = await readRows(memoryOpener(root), "obs/big", 0, 2);
    expect(page.rows[0][0]).toBe(9007199254740993n);
  });

  it("decodes a categorical page to labels with missing as null", async () => {
    const root = fresh();
    await categorical(root, [0, 1, -1, 2], ["B", "CD8 T", "Fib"], { "encoding-type": "categorical" });
    const page = await readRows(memoryOpener(root), "obs/ct", 0, 4);
    expect(page.kind).toBe("categorical");
    expect(page.rows.map((r) => r[0])).toEqual(["B", "CD8 T", null, "Fib"]);
    expect(page.categories).toEqual(["B", "CD8 T", "Fib"]);
  });

  it("treats a codes+categories group without encoding-type as categorical", async () => {
    const root = fresh();
    await categorical(root, [0, 1, -1, 2], ["B", "CD8 T", "Fib"], {});
    const page = await readRows(memoryOpener(root), "obs/ct", 0, 4);
    expect(page.rows.map((r) => r[0])).toEqual(["B", "CD8 T", null, "Fib"]);
  });

  it("reuses categories when given", async () => {
    const root = fresh();
    await categorical(root, [0, 1, -1, 2], ["B", "CD8 T", "Fib"], { "encoding-type": "categorical" });
    const page = await readRows(memoryOpener(root), "obs/ct", 0, 4, { categories: ["x", "y", "z"] });
    expect(page.rows.map((r) => r[0])).toEqual(["x", "y", null, "z"]);
  });

  it("shows an out-of-range code instead of hiding it", async () => {
    const root = fresh();
    await categorical(root, [57], ["B", "CD8 T", "Fib"], { "encoding-type": "categorical" });
    const page = await readRows(memoryOpener(root), "obs/ct", 0, 1);
    expect(page.rows[0][0]).toEqual({ outOfRange: 57 });
  });

  it("masks a nullable-integer page", async () => {
    const root = fresh();
    await group(root, "obs/ni", { "encoding-type": "nullable-integer" });
    await array(root, "obs/ni/values", "int32", new Int32Array([1, 2, 3]));
    await array(root, "obs/ni/mask", "bool", new Uint8Array([0, 1, 0]));
    const page = await readRows(memoryOpener(root), "obs/ni", 0, 3);
    expect(page.kind).toBe("nullable-integer");
    expect(page.rows.map((r) => r[0])).toEqual([1, null, 3]);
  });

  it("masks a nullable-string page", async () => {
    const root = fresh();
    await group(root, "obs/ns", { "encoding-type": "nullable-string-array" });
    await array(root, "obs/ns/values", "string", ["a", "b"]);
    await array(root, "obs/ns/mask", "bool", new Uint8Array([1, 0]));
    const page = await readRows(memoryOpener(root), "obs/ns", 0, 2);
    expect(page.rows.map((r) => r[0])).toEqual([null, "b"]);
  });

  it("shows the first 50 columns of a wide 2-D array", async () => {
    const root = fresh();
    await array(root, "obsm/wide", "float32", new Float32Array(800).map((_, i) => i), [10, 80], [5, 16]);
    const page = await readRows(memoryOpener(root), "obsm/wide", 0, 10);
    expect(page.rows[0].length).toBe(50);
    expect(page.rows[1][0]).toBe(80);
    expect(page.totalColumns).toBe(80);
  });

  it("keeps all columns of a narrow 2-D array", async () => {
    const root = fresh();
    await array(root, "obsm/X_umap", "float32", new Float32Array(20).map((_, i) => i), [10, 2], [4, 2]);
    const page = await readRows(memoryOpener(root), "obsm/X_umap", 0, 10);
    expect(page.rows[0]).toEqual([0, 1]);
    expect(page.rows[9]).toEqual([18, 19]);
  });

  it("rejects a plain group", async () => {
    const root = fresh();
    await group(root, "obs", { "encoding-type": "dataframe" });
    await expect(readRows(memoryOpener(root), "obs", 0, 10)).rejects.toThrow(
      "Not an array or an encoded column: obs",
    );
  });
});

describe("readScalar", () => {
  it("reads a 0-d scalar", async () => {
    const root = fresh();
    await array(root, "uns/x", "float64", new Float64Array([0.5]), [], []);
    expect(await readScalar(memoryOpener(root), "uns/x")).toBe(0.5);
  });
});
