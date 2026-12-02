import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TemplateLayoutDesigner } from "../app/template-layout-designer";
import { createTemplateField, TemplateLayout } from "../app/template-layout-model";
import { Page } from "../app/workspace-model";

const page: Page = { id: "page", title: "Page", template: "plain", blocks: [], strokes: [], regions: [], attachments: [] };
const layout: TemplateLayout = {
  id: "layout", name: "Precision", target: { kind: "built-in", template: "plain" }, version: 1, instantiateOnNewPage: false,
  createdAt: "2026-07-14T00:00:00.000Z", updatedAt: "2026-07-14T00:00:00.000Z",
  pages: [{ sourcePage: "all", guides: [], fields: [createTemplateField({ id: "field", name: "Resizable", rect: { x: 100, y: 120, width: 160, height: 80 } })] }],
};

describe("template layout designer interactions", () => {
  it("opens and focuses Suggestions from the workflow stepper", () => {
    const frame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    const suggestion = {
      id: "candidate", origin: "raster" as const, confidence: .72, selected: false, reasons: ["detected rule"],
      field: createTemplateField({ id: "candidate", name: "Suggested field", rect: { x: 90, y: 160, width: 220, height: 42 }, origin: "raster", confidence: .72 }),
    };
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} suggestionsBySourcePage={{ 1: [suggestion] }} onSave={() => undefined} onClose={() => undefined} />);

    fireEvent.click(screen.getByRole("button", { name: "Suggest" }));
    expect(screen.getByRole("button", { name: "Design" })).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("button", { name: "Suggestions" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("region", { name: "Suggested fields" })).toHaveFocus();
    frame.mockRestore();
  });

  it("keeps the inspector count-first and avoids a duplicate new-layout save action", () => {
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} onSave={() => undefined} onClose={() => undefined} />);

    expect(screen.getByRole("button", { name: "Layout settings" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Save layout" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save draft" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Layout settings" }));
    expect(screen.getByRole("button", { name: "Layout settings" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText("Layout name")).toBeInTheDocument();
  });

  it("keeps writing preview free of selection chrome and guides", () => {
    const previewLayout = structuredClone(layout);
    previewLayout.pages[0].guides = [{ id: "baseline", axis: "y", position: 180, kind: "baseline", label: "Baseline" }];
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={previewLayout} onSave={() => undefined} onClose={() => undefined} />);

    expect(document.querySelectorAll("[data-layout-field].selected")).toHaveLength(1);
    expect(document.querySelectorAll(".layout-field-handle")).toHaveLength(1);
    expect(document.querySelectorAll(".layout-saved-guide")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Toggle layout preview" }));
    expect(document.querySelectorAll("[data-layout-field].is-preview")).toHaveLength(1);
    expect(document.querySelectorAll("[data-layout-field].selected")).toHaveLength(0);
    expect(document.querySelectorAll(".layout-field-handle")).toHaveLength(0);
    expect(document.querySelectorAll(".layout-field-resize")).toHaveLength(0);
    expect(document.querySelectorAll(".layout-saved-guide")).toHaveLength(0);
  });

  it("quietly labels compact fields and exposes only the functional southeast affordance", () => {
    const compactLayout = structuredClone(layout);
    compactLayout.pages[0].fields[0] = createTemplateField({
      id: "compact", name: "Invoice reference", origin: "raster", confidence: .72,
      rect: { x: 100, y: 120, width: 160, height: 30 },
    });
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={compactLayout} onSave={() => undefined} onClose={() => undefined} />);

    const field = document.querySelector<HTMLElement>("[data-layout-field]")!;
    expect(field).toHaveClass("is-compact");
    expect(field).toHaveAttribute("title", "Invoice reference · raster · 72%");
    expect(field.querySelector(".layout-field-meta")).toBeNull();
    expect(field.querySelectorAll(".layout-field-handle")).toHaveLength(1);
    expect(field.querySelector(".layout-field-handle")).toHaveClass("handle-se");
    expect(screen.getByText("Origin: raster · 72% confidence")).toBeInTheDocument();
  });

  it("progressively discloses advanced geometry and typography controls", () => {
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={layout} onSave={() => undefined} onClose={() => undefined} />);

    const summary = screen.getByText("Geometry & typography");
    const details = summary.closest("details")!;
    expect(details).not.toHaveAttribute("open");
    fireEvent.click(summary);
    expect(details).toHaveAttribute("open");
    expect(screen.getByRole("spinbutton", { name: "Font size" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "x" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Fit Lines (needs nearby line guides)" })).toBeDisabled();
    expect(screen.getByText("Fit Lines needs two distinct nearby horizontal line or baseline guides.")).toBeInTheDocument();
  });

  it("edits reference-style field controls, links padding by axis, and fits measured guide lines", () => {
    const onSave = vi.fn();
    const guided = structuredClone(layout);
    guided.pages[0].guides = [
      { id: "line-1", axis: "y", position: 120, kind: "baseline" },
      { id: "line-2", axis: "y", position: 150, kind: "baseline" },
      { id: "line-3", axis: "y", position: 180, kind: "baseline" },
    ];
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={guided} onSave={onSave} onClose={() => undefined} />);

    fireEvent.change(screen.getByLabelText("Text type"), { target: { value: "single-line" } });
    fireEvent.change(screen.getByLabelText("Line spacing"), { target: { value: "fit-lines" } });
    fireEvent.change(screen.getByLabelText("Padding top"), { target: { value: "8" } });
    fireEvent.change(screen.getByLabelText("Padding left"), { target: { value: "12" } });
    expect(screen.getByLabelText("Padding bottom")).toHaveValue(8);
    expect(screen.getByLabelText("Padding right")).toHaveValue(12);
    fireEvent.click(screen.getByRole("button", { name: "Unlock linked padding" }));
    fireEvent.change(screen.getByLabelText("Padding top"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Align center" }));
    fireEvent.click(screen.getByRole("button", { name: "Update layout" }));

    const field = onSave.mock.calls[0][0].pages[0].fields[0];
    expect(field).toMatchObject({ multiline: false, textAlign: "center", padding: { top: 5, right: 12, bottom: 8, left: 12 } });
    expect(field.lineHeight).toBeCloseTo(30 / field.fontSize, 2);
  });

  it("rejects unusable or materially irregular guide pitches and checks Fit Lines typography as a pair", () => {
    const withGuides = (guides: TemplateLayout["pages"][number]["guides"], field?: ReturnType<typeof createTemplateField>) => {
      const next = structuredClone(layout);
      next.pages[0].guides = guides;
      if (field) next.pages[0].fields = [field];
      return next;
    };
    const tiny = withGuides([
      { id: "tiny-1", axis: "y", position: 120, kind: "baseline" },
      { id: "tiny-2", axis: "y", position: 126, kind: "baseline" },
    ]);
    const first = render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={tiny} onSave={() => undefined} onClose={() => undefined} />);
    expect(screen.getByRole("option", { name: "Fit Lines (needs nearby line guides)" })).toBeDisabled();
    first.unmount();

    const irregular = withGuides([
      { id: "irregular-1", axis: "y", position: 120, kind: "line" },
      { id: "irregular-2", axis: "y", position: 150, kind: "line" },
      { id: "irregular-3", axis: "y", position: 210, kind: "line" },
    ]);
    const second = render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={irregular} onSave={() => undefined} onClose={() => undefined} />);
    expect(screen.getByRole("option", { name: "Fit Lines (needs nearby line guides)" })).toBeDisabled();
    const wideType = withGuides([
      { id: "regular-1", axis: "y", position: 120, kind: "line" },
      { id: "regular-2", axis: "y", position: 150, kind: "line" },
      { id: "regular-3", axis: "y", position: 180, kind: "line" },
    ], createTemplateField({ id: "wide-type", name: "Wide type", rect: { x: 100, y: 120, width: 160, height: 80 }, fontSize: 96, lineHeight: 1.35 }));
    second.unmount();
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={wideType} onSave={() => undefined} onClose={() => undefined} />);
    expect(screen.getByLabelText("Line spacing")).toHaveValue("1.35");
  });

  it("reorders fields through explicit up and down actions", () => {
    const onSave = vi.fn();
    const multi = structuredClone(layout);
    multi.pages[0].fields = [
      createTemplateField({ id: "one", name: "One", tabOrder: 0, rect: { x: 100, y: 120, width: 80, height: 40 } }),
      createTemplateField({ id: "two", name: "Two", tabOrder: 1, rect: { x: 300, y: 120, width: 80, height: 40 } }),
    ];
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={multi} onSave={onSave} onClose={() => undefined} />);

    fireEvent.click(screen.getByText("Choose field"));
    fireEvent.click(screen.getAllByText("One").map((node) => node.closest("button")).find(Boolean)!);
    expect(screen.getByRole("button", { name: "Move One up" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Move One down" }));
    expect(screen.getByRole("button", { name: "Move One up" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Update layout" }));
    expect(onSave.mock.calls[0][0].pages[0].fields.sort((left: { tabOrder: number }, right: { tabOrder: number }) => left.tabOrder - right.tabOrder).map((field: { name: string }) => field.name)).toEqual(["Two", "One"]);
  });

  it("keeps suggestion review in Design and opens Apply for a saved layout", () => {
    const onApply = vi.fn();
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} initial={layout} onSave={() => undefined} onApply={onApply} onClose={() => undefined} />);

    expect(screen.getByRole("navigation", { name: "Writing layout workflow" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Design" })).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("region", { name: "Suggested fields" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ id: layout.id, name: layout.name }));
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

    const one = screen.getAllByText("One").map((label) => label.closest<HTMLElement>("[data-layout-field]")).find(Boolean)!;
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

  it("summarizes confidence and accepts only reliable suggestions in bulk", () => {
    const onSave = vi.fn();
    const suggestion = (id: string, confidence: number) => ({
      id, origin: "raster" as const, confidence, selected: false, reasons: ["detected rule"],
      field: createTemplateField({ id, name: id === "high" ? "Reliable row" : "Review row", rect: { x: 90, y: id === "high" ? 160 : 220, width: 220, height: 42 }, origin: "raster", confidence }),
    });
    render(<TemplateLayoutDesigner page={page} sourcePageCount={1} suggestionsBySourcePage={{ 1: [suggestion("high", .91), suggestion("low", .64)] }} onSave={onSave} onClose={() => undefined} />);

    expect(screen.getByText("1 reliable · 1 need review")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept reliable" }));
    expect(screen.getByRole("button", { name: "Reliable accepted" })).toBeDisabled();
    expect(screen.getByRole("region", { name: "Field list" })).toHaveTextContent("Reliable row");
    expect(screen.getByRole("region", { name: "Field list" })).not.toHaveTextContent("Review row");

    fireEvent.click(screen.getByRole("button", { name: "Save layout" }));
    expect(onSave.mock.calls[0][0].pages[0].fields.map((field: { name: string }) => field.name)).toEqual(["Reliable row"]);
  });
});
