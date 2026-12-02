import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TemplateLayoutDesigner } from "../app/template-layout-designer";
import { createTemplateField, TemplateLayout } from "../app/template-layout-model";
import { Page } from "../app/workspace-model";

const page: Page = { id: "page", title: "Page", template: "plain", blocks: [], strokes: [], regions: [], attachments: [] };
const landscapePage: Page = { ...page, backgroundAssetId: "landscape", backgroundMime: "image/png", backgroundWidth: 1584, backgroundHeight: 1224 };
const layout: TemplateLayout = {
  id: "layout", name: "Precision", target: { kind: "built-in", template: "plain" }, version: 1, instantiateOnNewPage: false,
  createdAt: "2026-07-14T00:00:00.000Z", updatedAt: "2026-07-14T00:00:00.000Z",
  pages: [{ sourcePage: "all", guides: [], fields: [createTemplateField({ id: "field", name: "Resizable", rect: { x: 100, y: 120, width: 160, height: 80 } })] }],
};

describe("template layout designer interactions", () => {
  it("keeps imported landscape surfaces proportional and maps pointer Y through the source transform", () => {
    const onSave = vi.fn();
    render(<TemplateLayoutDesigner page={landscapePage} sourcePageCount={1} initial={layout} onSave={onSave} onClose={() => undefined} />);
    const surface = screen.getByLabelText("Layout surface for Every source page");
    expect(surface).toHaveStyle({ width: "410px" });
    expect(Number.parseFloat(surface.getAttribute("style")?.match(/height:\s*([^;]+)/)?.[1] ?? "0")).toBeCloseTo(316.81818, 4);
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 410, bottom: 316.8125, width: 410, height: 316.8125, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.pointerDown(surface, { pointerId: 1, clientX: 40, clientY: 30 });
    fireEvent.pointerMove(surface, { pointerId: 1, clientX: 120, clientY: 110 });
    fireEvent.pointerUp(surface, { pointerId: 1, clientX: 120, clientY: 110 });
    fireEvent.click(screen.getByRole("button", { name: "Update layout" }));
    const added = onSave.mock.calls[0][0].pages[0].fields.at(-1);
    expect(added.rect.y).toBeGreaterThan(95);
    expect(added.rect.y).toBeLessThan(110);
    expect(added.rect.height).toBeGreaterThan(250);
    expect(added.rect.height).toBeLessThan(285);
    expect(Number.parseFloat((screen.getByText("Resizable").closest<HTMLElement>("[data-layout-field]")?.style.top ?? "0").replace("px", ""))).toBeCloseTo(120 * 0.5 * (820 * 1224 / (1060 * 1584)), 3);
  });

  it("uses the fixed 50% surface coordinates and preserves the opposite resize anchor", () => {
    const onSave = vi.fn();
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={layout} onSave={onSave} onClose={() => undefined} />);
    const surface = screen.getByLabelText("Layout surface for Every source page");
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 410, bottom: 530, width: 410, height: 530, x: 0, y: 0, toJSON: () => ({}) });
    const resize = screen.getByRole("button", { name: "Resize Resizable" });
    // Field right edge starts at 130 screen px; 205px is canonical page center (410).
    fireEvent.pointerDown(resize, { pointerId: 1, clientX: 130, clientY: 100 });
    fireEvent.pointerMove(surface, { pointerId: 1, clientX: 205, clientY: 100 });
    fireEvent.pointerUp(surface, { pointerId: 1, clientX: 205, clientY: 100 });
    fireEvent.click(screen.getByRole("button", { name: "Update layout" }));
    const field = onSave.mock.calls[0][0].pages[0].fields[0];
    expect(field.rect).toMatchObject({ x: 100, y: 120, width: 310, height: 80 });
  });

  it("draws a snapped live preview, displays its measurements, honors Alt, and bounds a click-sized field", () => {
    const onSave = vi.fn();
    const guided = structuredClone(layout);
    guided.pages[0].guides = [
      { id: "right", axis: "x", position: 300, kind: "edge" },
      { id: "bottom", axis: "y", position: 240, kind: "edge" },
    ];
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={guided} onSave={onSave} onClose={() => undefined} />);
    const surface = screen.getByLabelText("Layout surface for Every source page");
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 410, bottom: 530, width: 410, height: 530, x: 0, y: 0, toJSON: () => ({}) });

    fireEvent.pointerDown(surface, { pointerId: 1, clientX: 52, clientY: 62 });
    fireEvent.pointerMove(surface, { pointerId: 1, clientX: 150, clientY: 120 });
    expect(document.querySelectorAll(".layout-snap-guide")).toHaveLength(2);
    expect(screen.getByText("x 104 · y 124 · 196 × 116")).toBeInTheDocument();
    const preview = document.querySelector<HTMLElement>(".layout-drawing-preview")!;
    expect(preview).toHaveStyle({ left: "52px", top: "62px", width: "98px", height: "58px" });
    fireEvent.pointerUp(surface, { pointerId: 1, clientX: 150, clientY: 120 });

    fireEvent.pointerDown(surface, { pointerId: 2, clientX: 200, clientY: 200, altKey: true });
    fireEvent.pointerMove(surface, { pointerId: 2, clientX: 260, clientY: 240, altKey: true });
    expect(document.querySelectorAll(".layout-snap-guide")).toHaveLength(0);
    fireEvent.pointerUp(surface, { pointerId: 2, clientX: 260, clientY: 240, altKey: true });

    fireEvent.pointerDown(surface, { pointerId: 3, clientX: 400, clientY: 500 });
    fireEvent.pointerUp(surface, { pointerId: 3, clientX: 400, clientY: 500 });
    fireEvent.click(screen.getByRole("button", { name: "Update layout" }));
    const fields = onSave.mock.calls[0][0].pages[0].fields;
    expect(fields.at(-3)?.rect).toMatchObject({ x: 104, y: 124, width: 196, height: 116 });
    expect(fields.at(-2)?.rect).toMatchObject({ x: 400, y: 400, width: 120, height: 80 });
    expect(fields.at(-1)?.rect).toMatchObject({ x: 480, y: 930, width: 340, height: 130 });
  });

  it("marquee-selects fields, moves the group, supports keyboard nudge and duplicate/delete", () => {
    const onSave = vi.fn();
    const multi = structuredClone(layout);
    multi.pages[0].fields = [
      createTemplateField({ id: "one", name: "One", rect: { x: 100, y: 120, width: 80, height: 40 } }),
      createTemplateField({ id: "two", name: "Two", rect: { x: 300, y: 120, width: 80, height: 40 } }),
    ];
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={multi} onSave={onSave} onClose={() => undefined} />);
    const surface = screen.getByLabelText("Layout surface for Every source page");
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 410, bottom: 530, width: 410, height: 530, x: 0, y: 0, toJSON: () => ({}) });

    fireEvent.pointerDown(surface, { pointerId: 1, clientX: 40, clientY: 40, shiftKey: true });
    fireEvent.pointerMove(surface, { pointerId: 1, clientX: 210, clientY: 110, shiftKey: true });
    fireEvent.pointerUp(surface, { pointerId: 1, clientX: 210, clientY: 110, shiftKey: true });
    expect(screen.getByRole("toolbar", { name: "2 selected fields" })).toBeInTheDocument();

    const one = screen.getByText("One").closest<HTMLElement>("[data-layout-field]")!;
    fireEvent.pointerDown(one, { pointerId: 2, clientX: 70, clientY: 80 });
    fireEvent.pointerMove(surface, { pointerId: 2, clientX: 90, clientY: 80 });
    fireEvent.pointerUp(surface, { pointerId: 2, clientX: 90, clientY: 80 });
    fireEvent.keyDown(surface, { key: "ArrowRight" });
    fireEvent.click(screen.getByRole("button", { name: "Duplicate selected fields" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete selected fields" }));
    fireEvent.click(screen.getByRole("button", { name: "Update layout" }));
    const fields = onSave.mock.calls[0][0].pages[0].fields;
    expect(fields).toHaveLength(2);
    expect(fields.map((field: { rect: { x: number } }) => field.rect.x)).toEqual([141, 341]);
  });

  it("reviews suggestions independently on each source page", () => {
    const onSave = vi.fn();
    const suggestion = (id: string, name: string, x: number) => ({
      id, origin: "pdf-vector" as const, confidence: .62, selected: false, reasons: ["vector rule"],
      field: createTemplateField({ id, name, rect: { x, y: 160, width: 220, height: 42 }, origin: "pdf-vector", confidence: .62 }),
    });
    render(<TemplateLayoutDesigner page={page} sourcePageCount={2} suggestionsBySourcePage={{ 1: [suggestion("one", "First candidate", 90)], 2: [suggestion("two", "Second candidate", 120)] }} onSave={onSave} onClose={() => undefined} />);
    const selector = screen.getByRole("combobox", { name: "Layout source page" });
    expect(screen.getByText(/pdf-vector · 62% · vector rule/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    fireEvent.change(selector, { target: { value: "2" } });
    expect(screen.getByText("Second candidate")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    fireEvent.click(screen.getByRole("button", { name: "Save layout" }));
    const pages = onSave.mock.calls[0][0].pages;
    expect(pages.find((entry: { sourcePage: number }) => entry.sourcePage === 1)?.fields).toHaveLength(0);
    expect(pages.find((entry: { sourcePage: number }) => entry.sourcePage === 2)?.fields.map((field: { id: string }) => field.id)).toEqual(["two-p2"]);
  });
});
