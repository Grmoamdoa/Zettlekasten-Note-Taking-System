import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderedFirstLineBaselineOffset } from "../app/baseline-metrics";
import { Workspace } from "../app/workspace";

const openSystemNote = async (user: ReturnType<typeof userEvent.setup>) => {
  if (!screen.queryByRole("complementary", { name: "Workspace" })) await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  await screen.findByRole("tree", { name: "Files and folders" });
  await user.dblClick(screen.getByTestId("note-systems-note"));
};

const stageRect = (zoom: number) => ({ left: 0, top: 0, right: 820 * zoom, bottom: 1060 * zoom, width: 820 * zoom, height: 1060 * zoom, x: 0, y: 0, toJSON: () => ({}) });
const point = (x: number, y: number, zoom: number) => ({ clientX: x * zoom, clientY: y * zoom });

describe("notebook precision DOM interactions", () => {
  for (const zoom of [50, 78, 100, 150, 200]) {
    it(`keeps creation snapping and the 8px drag threshold screen-constant at ${zoom}%`, async () => {
      const user = userEvent.setup();
      render(<Workspace />);
      await screen.findByRole("navigation", { name: "Current location" });
      await openSystemNote(user);
      if (zoom !== 78) {
        const zoomInput = screen.getByRole("spinbutton", { name: "Notebook zoom percentage" });
        fireEvent.change(zoomInput, { target: { value: String(zoom) } });
        fireEvent.blur(zoomInput);
        await waitFor(() => expect(zoomInput).toHaveValue(zoom));
      }
      const stage = screen.getByTestId("note-stage");
      Object.defineProperty(stage, "getBoundingClientRect", { configurable: true, value: () => stageRect(zoom / 100) });
      const before = document.querySelectorAll('[data-testid^="object-"]').length;

      await user.click(screen.getByRole("button", { name: "Text" }));
      // These canonical edges sit inside the same 8-screen-pixel snap window
      // at every zoom: x=84 resolves to the 82px object edge and its first
      // line resolves to the ruled 704px baseline.
      fireEvent.pointerDown(stage, { pointerId: 1, ...point(84, 672, zoom / 100) });
      fireEvent.pointerMove(stage, { pointerId: 1, ...point(204, 722, zoom / 100) });
      expect(document.querySelectorAll(".precision-guide").length).toBeGreaterThan(0);
      expect(document.querySelector(".text-creation-preview")).toBeInTheDocument();
      expect(document.querySelector(".precision-measurement")).toHaveTextContent(/120 × 50/);
      fireEvent.pointerUp(stage, { pointerId: 1, ...point(204, 722, zoom / 100) });
      await waitFor(() => expect(document.querySelectorAll('[data-testid^="object-"]')).toHaveLength(before + 1));
      const created = [...document.querySelectorAll<HTMLElement>('[data-testid^="object-"]')].at(-1)!;
      expect(created).toHaveStyle({ left: "82px", top: "671.875px", width: "120px", height: "50px" });

      await user.click(screen.getByRole("button", { name: "Text" }));
      fireEvent.pointerDown(stage, { pointerId: 2, ...point(400, 820, zoom / 100) });
      // Seven CSS pixels stays below the screen-space threshold at every zoom.
      fireEvent.pointerMove(stage, { pointerId: 2, clientX: 400 * zoom / 100 + 7, clientY: 820 * zoom / 100 });
      fireEvent.pointerUp(stage, { pointerId: 2, clientX: 400 * zoom / 100 + 7, clientY: 820 * zoom / 100 });
      await waitFor(() => expect(document.querySelectorAll('[data-testid^="object-"]')).toHaveLength(before + 2));
      const tiny = [...document.querySelectorAll<HTMLElement>('[data-testid^="object-"]')].at(-1)!;
      expect(tiny).toHaveStyle({ width: "340px", height: "130px" });
    });
  }

  it("honors Alt bypass, Shift axis lock, group movement, and anchored resize in the notebook DOM", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");
    Object.defineProperty(stage, "getBoundingClientRect", { configurable: true, value: () => stageRect(1) });

    await user.click(screen.getByRole("button", { name: "Text" }));
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 86, clientY: 680, altKey: true });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 206, clientY: 730, altKey: true });
    expect(document.querySelectorAll(".precision-guide")).toHaveLength(0);
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 206, clientY: 730, altKey: true });
    const altField = [...document.querySelectorAll<HTMLElement>('[data-testid^="object-"]')].at(-1)!;
    expect(altField).toHaveStyle({ left: "86px" });

    const first = screen.getByTestId("object-block-2");
    const second = screen.getByTestId("object-block-3");
    fireEvent.pointerDown(first, { pointerId: 2, clientX: 100, clientY: 180 });
    fireEvent.pointerDown(second, { pointerId: 3, clientX: 100, clientY: 370, ctrlKey: true });
    expect(screen.getByRole("toolbar", { name: "2 selected writing fields" })).toBeInTheDocument();
    const before = [first, second].map((element) => ({ x: Number.parseFloat(element.style.left), y: Number.parseFloat(element.style.top) }));
    fireEvent.pointerDown(second.querySelector<HTMLButtonElement>(".block-drag-handle")!, { pointerId: 4, clientX: 200, clientY: 370 });
    fireEvent.pointerMove(stage, { pointerId: 4, clientX: 280, clientY: 400, shiftKey: true });
    fireEvent.pointerUp(stage, { pointerId: 4, clientX: 280, clientY: 400, shiftKey: true });
    const deltas = [first, second].map((element, index) => ({ x: Number.parseFloat(element.style.left) - before[index].x, y: Number.parseFloat(element.style.top) - before[index].y }));
    expect(deltas[0].x).toBe(deltas[1].x);
    expect(deltas[0].x).toBeGreaterThan(0);
    expect(deltas.map((delta) => delta.y)).toEqual([0, 0]);

    fireEvent.pointerDown(first, { pointerId: 5, clientX: 180, clientY: 180 });
    const resize = first.querySelector<HTMLButtonElement>(".resize-handle")!;
    const x = Number.parseFloat(first.style.left); const y = Number.parseFloat(first.style.top);
    fireEvent.pointerDown(resize, { pointerId: 6, clientX: 500, clientY: 300 });
    // The dragged edges land four canonical pixels short of the page/right and
    // next-block/bottom guides. Resize snapping changes only width/height.
    fireEvent.pointerMove(stage, { pointerId: 6, clientX: 496, clientY: 340 });
    fireEvent.pointerUp(stage, { pointerId: 6, clientX: 496, clientY: 340 });
    expect(first).toHaveStyle({ left: `${x}px`, top: `${y}px`, width: "650px", height: "190px" });
  });

  it("keeps the DOM first-line baseline marker aligned with shared chrome at every required zoom", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const block = screen.getByTestId("object-block-2");
    const expectedOffset = renderedFirstLineBaselineOffset({ fontFamily: "Inter", fontSize: 24, lineHeight: 1.65, paddingTop: 8 });
    const zoomInput = screen.getByRole("spinbutton", { name: "Notebook zoom percentage" });
    for (const zoom of [50, 78, 100, 150, 200]) {
      fireEvent.change(zoomInput, { target: { value: String(zoom) } });
      fireEvent.blur(zoomInput);
      await waitFor(() => expect(zoomInput).toHaveValue(zoom));
      const marker = block.querySelector<HTMLElement>(".first-line-baseline-marker")!;
      expect(marker.style.top).toBe(`${expectedOffset}px`);
      expect(Number(marker.dataset.firstLineBaseline)).toBeCloseTo(165 + expectedOffset, 8);
      expect(document.querySelector<HTMLElement>(".canvas-wrap")?.style.getPropertyValue("--zoom")).toBe(String(zoom / 100));
      expect(document.querySelector<HTMLElement>(".canvas-wrap")?.style.getPropertyValue("--inverse-zoom")).toBe(String(100 / zoom));
    }
  });
});
