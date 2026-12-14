import { chatErrorMessage, HttpError } from './types'
import { describe, it, expect } from "vitest";
import type { ToolProgress, ToolPart, ChartHint } from "./types";

describe("chart types", () => {
  it("ToolProgress accepts an optional chart field", () => {
    const evt: ToolProgress = {
      type: "tool_progress",
      tool: "top_expressed_genes",
      status: "ok",
      chart: { type: "top_genes_bar", data: { genes: ["CD8A"] } },
    };
    expect(evt.chart?.type).toBe("top_genes_bar");
  });

  it("ToolProgress without chart still typechecks", () => {
    const evt: ToolProgress = {
      type: "tool_progress",
      tool: "x",
      status: "started",
    };
    expect(evt.chart).toBeUndefined();
  });

  it("ToolPart accepts a chart field", () => {
    const part: ToolPart = {
      kind: "tool",
      tool: "gene_panel_by_obs",
      status: "ok",
      chart: { type: "gene_panel_dotplot", data: { genes: [], categories: [] } },
    };
    expect(part.chart?.type).toBe("gene_panel_dotplot");
  });

  it("ToolPart without chart still typechecks", () => {
    const part: ToolPart = {
      kind: "tool",
      tool: "some_tool",
      status: "ok",
    };
    expect(part.chart).toBeUndefined();
  });

  it("ChartHint with null data is valid", () => {
    const hint: ChartHint = {
      type: "some_chart",
      data: null,
    };
    expect(hint.type).toBe("some_chart");
    expect(hint.data).toBeNull();
  });
});

describe('chatErrorMessage', () => {
  it('uses the server message for the signed-out limits (429) and size caps (413)', () => {
    for (const status of [413, 429]) {
      expect(chatErrorMessage(new HttpError(status, JSON.stringify({ detail: 'plain words' })))).toBe('plain words')
    }
  })

  it('keeps the existing text for other errors', () => {
    expect(chatErrorMessage(new HttpError(500, 'boom'))).toBe('HTTP 500: boom')
    expect(chatErrorMessage(new Error('offline'))).toBe('offline')
  })

  it('ends with the request ref when the server sent one', () => {
    expect(chatErrorMessage(new HttpError(500, 'boom', 'r-abc123def456'))).toBe('HTTP 500: boom (ref r-abc123def456)')
    expect(chatErrorMessage(new HttpError(429, JSON.stringify({ detail: 'plain words' }), 'r-abc123def456'))).toBe(
      'plain words (ref r-abc123def456)',
    )
    expect(chatErrorMessage(new HttpError(413, JSON.stringify({ detail: 'plain words' }), 'r-abc123def456'))).toBe(
      'plain words (ref r-abc123def456)',
    )
  })
})
