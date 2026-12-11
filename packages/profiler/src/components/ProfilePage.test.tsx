import { describe, it, expect, beforeEach, beforeAll } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { getProfileHistory } from "../storage";
import ProfilePage from "./ProfilePage";

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  // jsdom can't measure SVG text; the charts' axis labels ask.
  (SVGElement.prototype as unknown as { getComputedTextLength: () => number }).getComputedTextLength = () => 0;
});

describe("ProfilePage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders empty state when no history exists", () => {
    render(<ProfilePage />);
    expect(screen.getByText(/no profile sessions saved/i)).toBeTruthy();
  });

  it("renders the page title", () => {
    render(<ProfilePage />);
    expect(screen.getAllByText("Profile History").length).toBeGreaterThan(0);
  });

  it("renders action buttons", () => {
    render(<ProfilePage />);
    const buttons = screen.getAllByRole("button");
    const buttonTexts = buttons.map((b) => b.textContent);
    expect(buttonTexts.some((t) => t?.includes("Download"))).toBe(true);
    expect(buttonTexts.some((t) => t?.includes("Import"))).toBe(true);
  });

  it("deletes the session on the row clicked, not the one stored at that row's position", () => {
    // Stored oldest first; the table shows newest first.
    const entry = { id: 1, method: "obs", key: "obs:a", cacheHit: false, startTime: 0, duration: 10 };
    const older = { url: "https://cdn.example/older.zarr", timestamp: 1_000, nObs: 1, nVar: 1, entries: [entry] };
    const newer = { url: "https://cdn.example/newer.zarr", timestamp: 2_000, nObs: 1, nVar: 1, entries: [entry] };
    localStorage.setItem("czl:profileHistory", JSON.stringify([older, newer]));
    render(<ProfilePage />);

    const firstRow = screen.getAllByRole("row").filter((r) => r.querySelector("td"))[0];
    expect(within(firstRow).getByText("newer.zarr")).toBeTruthy();
    // The row's delete button (icon only; the other button expands the row).
    fireEvent.click(firstRow.querySelector(".ant-btn-dangerous")!);

    expect(getProfileHistory().map((s) => s.url)).toEqual([older.url]);
  });
});
