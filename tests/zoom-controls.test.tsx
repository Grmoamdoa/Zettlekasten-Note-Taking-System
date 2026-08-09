import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ZoomControls } from "../app/zoom-controls";
import { canvasContentBounds, fitCanvasViewport, notebookFitZoomPercent } from "../app/zoom-geometry";
import { Workspace, workspaceStorage } from "../app/workspace";

const openNote = async (user: ReturnType<typeof userEvent.setup>, testId: string) => {
  if (!screen.queryByRole("complementary", { name: "Workspace" })) await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  await screen.findByRole("tree", { name: "Files and folders" });
  await user.dblClick(screen.getByTestId(testId));
};

describe("zoom disclosure geometry", () => {
  it("finds the bounded Notebook fit without treating Actual size as Fit page", () => {
    const spacious = notebookFitZoomPercent({ width: 1200, height: 1600, padding: { top: 100, bottom: 100 }, breathingRoom: 24 });
    const withInspector = notebookFitZoomPercent({ width: 1200, height: 1600, padding: { top: 100, bottom: 100 }, occlusion: { right: 300 }, breathingRoom: 24 });
    expect(spacious).toBe(127);
    expect(withInspector).toBe(103);
    expect(withInspector).not.toBe(100);
    expect(notebookFitZoomPercent({ width: 400, height: 400 })).toBe(40);
  });

  it("fits rotated Canvas objects and freehand content inside the viewport", () => {
    const page = {
      blocks: [{ x: 100, y: 120, width: 200, height: 80, rotation: 45 }],
      attachments: [],
      regions: [{ x: 500, y: 500, width: 80, height: 80, rotation: 0, points: [{ x: 490, y: 480 }, { x: 620, y: 620 }] }],
      strokes: [{ size: 10, points: [{ x: -20, y: 20 }, { x: 40, y: 70 }] }],
    } as never;
    const bounds = canvasContentBounds(page);
    expect(bounds).toEqual(expect.objectContaining({ x: -25, y: 15 }));
    const fit = fitCanvasViewport(bounds!, { width: 900, height: 600 });
    expect(fit.zoom).toBeLessThanOrEqual(1.2);
    expect(fit.panX + bounds!.x * fit.zoom).toBeGreaterThanOrEqual(0);
    expect(fit.panY + bounds!.y * fit.zoom).toBeGreaterThanOrEqual(0);
  });
});

describe("ZoomControls", () => {
  it("keeps an editable sibling trigger and exactly two open popover rows", async () => {
    const user = userEvent.setup();
    const onZoomChange = vi.fn();
    render(<ZoomControls mode="notebook" value={78} minimum={40} maximum={200} onZoomChange={onZoomChange} onActualSize={vi.fn()} onFit={vi.fn()} />);

    const root = screen.getByTestId("zoom-controls");
    const input = screen.getByRole("spinbutton", { name: "Notebook zoom percentage" });
    const trigger = screen.getByRole("button", { name: "Open zoom controls" });
    expect(root.querySelector(".zoom-trigger")?.children).toHaveLength(3);
    expect(input.parentElement).toBe(trigger.parentElement);
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);
    const popover = screen.getByTestId("zoom-popover");
    const rows = popover.querySelectorAll<HTMLElement>(":scope > .zoom-popover-row");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getAllByText("⌘−")).toHaveLength(1);
    expect(within(rows[0]).getAllByText("⌘+")).toHaveLength(1);
    expect(rows[0].querySelectorAll("button")).toHaveLength(0);
    expect(within(rows[1]).getByRole("button", { name: "Actual size" })).toBeInTheDocument();
    expect(within(rows[1]).getByRole("button", { name: "Fit page" })).toBeInTheDocument();
    expect(popover.querySelectorAll(".zoom-popover-row")).toHaveLength(2);
    expect(screen.getByRole("slider", { name: "Notebook zoom controls slider" })).toHaveAttribute("min", "40");
    expect(screen.getByRole("slider", { name: "Notebook zoom controls slider" })).toHaveAttribute("max", "200");
    expect(screen.getByRole("slider", { name: "Notebook zoom controls slider" })).toHaveAttribute("step", "1");
  });

  it("uses the Canvas contextual fit label and preserves exact percentage entry", async () => {
    const user = userEvent.setup();
    const onZoomChange = vi.fn();
    render(<ZoomControls mode="canvas" value={82} minimum={20} maximum={250} onZoomChange={onZoomChange} onActualSize={vi.fn()} onFit={vi.fn()} />);
    const input = screen.getByRole("spinbutton", { name: "Canvas zoom percentage" });
    await user.clear(input);
    await user.type(input, "143");
    await user.keyboard("{Enter}");
    expect(onZoomChange).toHaveBeenCalledWith(143);
    await user.click(screen.getByRole("button", { name: "Open zoom controls" }));
    expect(screen.getByRole("button", { name: "Fit content" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Fit page" })).not.toBeInTheDocument();
  });

  it("updates the 1-point slider, restores focus on Escape, and leaves outside focus alone", async () => {
    const user = userEvent.setup();
    const onZoomChange = vi.fn();
    render(<ZoomControls mode="notebook" value={78} minimum={40} maximum={200} onZoomChange={onZoomChange} onActualSize={vi.fn()} onFit={vi.fn()} />);
    const trigger = screen.getByRole("button", { name: "Open zoom controls" });
    await user.click(trigger);
    const slider = screen.getByRole("slider", { name: "Notebook zoom controls slider" });
    await waitFor(() => expect(slider).toHaveFocus());
    fireEvent.input(slider, { target: { value: "79" } });
    expect(onZoomChange).toHaveBeenLastCalledWith(79);
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("zoom-popover")).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());

    const outside = document.createElement("button");
    outside.textContent = "Outside";
    document.body.appendChild(outside);
    await user.click(trigger);
    await user.click(outside);
    expect(screen.queryByTestId("zoom-popover")).not.toBeInTheDocument();
    expect(outside).toHaveFocus();
    outside.remove();
  });

  it("calls Actual size and Fit page actions and closes the disclosure", async () => {
    const user = userEvent.setup();
    const onActualSize = vi.fn();
    const onFit = vi.fn();
    render(<ZoomControls mode="notebook" value={78} minimum={40} maximum={200} onZoomChange={vi.fn()} onActualSize={onActualSize} onFit={onFit} />);
    const trigger = screen.getByRole("button", { name: "Open zoom controls" });
    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Actual size" }));
    expect(onActualSize).toHaveBeenCalledOnce();
    expect(screen.queryByTestId("zoom-popover")).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
    await user.click(screen.getByRole("button", { name: "Open zoom controls" }));
    await user.click(screen.getByRole("button", { name: "Fit page" }));
    expect(onFit).toHaveBeenCalledOnce();
    expect(screen.queryByTestId("zoom-popover")).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

describe("Workspace zoom shortcuts", () => {
  it("steps by ten absolute percentage points, clamps, prevents browser zoom, and handles ⌘0", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openNote(user, "note-systems-note");
    const input = screen.getByRole("spinbutton", { name: "Notebook zoom percentage" });
    const zoomAt = async (value: number) => {
      fireEvent.change(input, { target: { value: String(value) } });
      fireEvent.blur(input);
      await waitFor(() => expect(input).toHaveValue(value));
    };
    await zoomAt(100);
    const minus = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, metaKey: true, key: "-", code: "Minus" });
    window.dispatchEvent(minus);
    await waitFor(() => expect(input).toHaveValue(90));
    const plusVariant = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, metaKey: true, key: "=", code: "Equal" });
    window.dispatchEvent(plusVariant);
    await waitFor(() => expect(input).toHaveValue(100));
    expect(minus.defaultPrevented).toBe(true);
    expect(plusVariant.defaultPrevented).toBe(true);
    await zoomAt(40);
    window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, metaKey: true, key: "-", code: "Minus" }));
    await waitFor(() => expect(input).toHaveValue(40));
    window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, metaKey: true, key: "0", code: "Digit0" }));
    await waitFor(() => expect(input).toHaveValue(100));
  });

  it("runs ⌘E from a rich-text editor without reserving the full scroll gutters", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openNote(user, "note-systems-note");
    const scroll = document.querySelector<HTMLElement>(".notebook-scroll")!;
    vi.spyOn(scroll, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 1000, bottom: 1000, width: 1000, height: 1000, x: 0, y: 0, toJSON: () => ({}) });
    scroll.style.padding = "105px 28px 178px";
    Object.defineProperties(scroll, { clientWidth: { configurable: true, value: 1000 }, clientHeight: { configurable: true, value: 1000 } });
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    editor.focus();
    const fit = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, metaKey: true, key: "e", code: "KeyE" });
    window.dispatchEvent(fit);
    const input = screen.getByRole("spinbutton", { name: "Notebook zoom percentage" });
    await waitFor(() => expect(input).toHaveValue(81));
    expect(fit.defaultPrevented).toBe(true);
    expect(editor).toHaveFocus();
  });

  it("keeps Canvas fit content available through the same compact popover", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openNote(user, "note-capture-note");
    const stage = screen.getByTestId("note-stage");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 500, bottom: 400, width: 500, height: 400, x: 0, y: 0, toJSON: () => ({}) });
    const input = screen.getByRole("spinbutton", { name: "Canvas zoom percentage" });
    await user.click(screen.getByRole("button", { name: "Open zoom controls" }));
    expect(screen.getByRole("button", { name: "Fit content" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Fit content" }));
    await waitFor(() => expect(input).not.toHaveValue(82));
  });

  it("does not expose standalone plus/minus zoom buttons", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openNote(user, "note-systems-note");
    await user.click(screen.getByRole("button", { name: "Open zoom controls" }));
    const popover = screen.getByTestId("zoom-popover");
    expect(popover.querySelectorAll("button")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Zoom in" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Zoom out" })).not.toBeInTheDocument();
  });
});

afterEach(async () => {
  await workspaceStorage.clearWorkspace(true);
});
