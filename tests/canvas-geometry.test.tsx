import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { clampGroupTranslation, clampTransformPositionToBounds, clampTransformToBounds, resizeDimensionsFromWorldDelta, TEXT_BOX_MINIMUM } from "../app/geometry";
import { RichTextBlock } from "../app/rich-text-block";
import { Workspace, workspaceStorage } from "../app/workspace";
import { starterWorkspace } from "../app/starter-workspace";

const stageRect = { left: 0, top: 0, right: 820, bottom: 1060, width: 820, height: 1060, x: 0, y: 0, toJSON: () => ({}) };

const openSystemNote = async (user: ReturnType<typeof userEvent.setup>) => {
  if (!screen.queryByRole("complementary", { name: "Workspace" })) await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  await screen.findByRole("tree", { name: "Files and folders" });
  await user.dblClick(screen.getByTestId("note-systems-note"));
};

const openCaptureCanvas = async (user: ReturnType<typeof userEvent.setup>) => {
  if (!screen.queryByRole("complementary", { name: "Workspace" })) await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  await screen.findByRole("tree", { name: "Files and folders" });
  await user.dblClick(screen.getByTestId("note-capture-note"));
};

describe("canvas geometry recovery and reflow", () => {
  it("keeps canonical obstacle slices unchanged across zoom levels and removes them from authored HTML", () => {
    const exclusions = [
      { side: "left" as const, width: 90, top: 22, height: 64 },
      { side: "left" as const, width: 124, top: 140, height: 42 },
      { side: "right" as const, width: 72, top: 80, height: 56 },
    ];
    const renderAtZoom = (zoom: number) => {
      const onChange = vi.fn();
      const view = render(<div style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }}><RichTextBlock id={`wrapped-${zoom}`} html="<div>Authored text remains editable beside obstacles.</div>" label={`Wrapped ${zoom}`} className="rich-editor" onChange={onChange} availableHeight={240} wrapExclusions={exclusions} /></div>);
      const editor = screen.getByRole("textbox", { name: `Wrapped ${zoom}` });
      const geometry = [...editor.querySelectorAll<HTMLElement>("[data-wrap-exclusion]")].map((item) => ({ side: item.dataset.wrapExclusion, width: item.style.width, height: item.style.height, shape: item.style.shapeOutside }));
      fireEvent.input(editor);
      expect(onChange).toHaveBeenLastCalledWith("<div>Authored text remains editable beside obstacles.</div>");
      view.unmount();
      return geometry;
    };

    const atHalf = renderAtZoom(.5);
    const atDouble = renderAtZoom(2);
    expect(atHalf).toEqual(atDouble);
    expect(atHalf).toEqual(expect.arrayContaining([
      expect.objectContaining({ side: "left", width: "124px", height: "182px" }),
      expect.objectContaining({ side: "right", width: "72px", height: "136px" }),
    ]));
  });

  it("only recovers an out-of-bounds object during manipulation and keeps grouped movement together", () => {
    const stored = { x: 780, y: 920, width: 270, height: 200, rotation: 0 };
    const recovered = clampTransformToBounds(stored);
    expect(stored).toEqual({ x: 780, y: 920, width: 270, height: 200, rotation: 0 });
    expect(recovered).toMatchObject({ x: 550, y: 860, width: 270, height: 200 });
    expect(clampGroupTranslation([
      { x: 500, y: 100, width: 180, height: 80, rotation: 0 },
      { x: 700, y: 100, width: 80, height: 80, rotation: 0 },
    ], { x: 80, y: 0 })).toEqual({ x: 40, y: 0 });
  });

  it("resizes in rotated local axes and keeps the smaller floor text-only", () => {
    const rotation = Math.PI / 4;
    const localDelta = { x: -160, y: -80 };
    const worldDelta = {
      x: localDelta.x * Math.cos(rotation) - localDelta.y * Math.sin(rotation),
      y: localDelta.x * Math.sin(rotation) + localDelta.y * Math.cos(rotation),
    };
    const transform = { x: 100, y: 100, width: 200, height: 100, rotation: 45 };

    expect(resizeDimensionsFromWorldDelta(transform, worldDelta, TEXT_BOX_MINIMUM)).toEqual({ width: 40, height: 32 });
    expect(resizeDimensionsFromWorldDelta(transform, worldDelta)).toEqual({ width: 80, height: 60 });
  });

  it("keeps an oversized grow field's complete dimensions while constraining only its moved position", () => {
    const overflowed = { x: 82, y: 165, width: 650, height: 1200, rotation: 0 };
    expect(clampTransformPositionToBounds(overflowed)).toEqual(overflowed);
    expect(clampTransformPositionToBounds({ ...overflowed, y: 5000 })).toEqual({ ...overflowed, y: 1000 });
    expect(clampTransformPositionToBounds({ ...overflowed, y: -5000 })).toEqual({ ...overflowed, y: -1140 });
    expect(clampTransformToBounds(overflowed).height).toBe(1060);
  });

  it("moves a text field grown below the notebook without clipping its height", async () => {
    const stored = structuredClone(starterWorkspace);
    stored.notes[0].pages[0].blocks[1].height = 1200;
    await workspaceStorage.saveWorkspace(stored);
    const user = userEvent.setup();

    try {
      render(<Workspace />);
      await screen.findByRole("navigation", { name: "Current location" });
      await openSystemNote(user);
      const stage = screen.getByTestId("note-stage");
      vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(stageRect);
      const field = screen.getByTestId("object-block-2");
      const handle = field.querySelector<HTMLButtonElement>(".block-drag-handle")!;

      expect(field).toHaveStyle({ top: "165px", height: "1200px" });
      fireEvent.pointerDown(handle, { pointerId: 31, clientX: 82, clientY: 165 });
      fireEvent.pointerMove(stage, { pointerId: 31, clientX: 82, clientY: 185 });
      fireEvent.pointerUp(stage, { pointerId: 31, clientX: 82, clientY: 185 });

      await waitFor(() => expect(field).not.toHaveStyle({ top: "165px" }));
      expect(field).toHaveStyle({ height: "1200px" });
    } finally {
      await workspaceStorage.clearWorkspace(true);
    }
  });

  it("keeps a selected overflowed field's resize proxy reachable, then recovers it only when transformed", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(stageRect);

    await user.click(screen.getByRole("button", { name: "Text" }));
    const before = document.querySelectorAll('[data-testid^="object-"]').length;
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 900, clientY: 100 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 1170, clientY: 300 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 1170, clientY: 300 });
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="object-"]')).toHaveLength(before + 1));
    const field = [...document.querySelectorAll<HTMLElement>('[data-testid^="object-"]')].at(-1)!;
    expect(field).toHaveStyle({ left: "900px", width: "270px" });
    // Both proxies are pulled inside the page while authored geometry stays untouched.
    expect(field.style.getPropertyValue("--drag-handle-left")).toBe("-103px");
    expect(field.style.getPropertyValue("--resize-handle-right")).toBe("354px");

    const resize = field.querySelector<HTMLButtonElement>(".resize-handle")!;
    fireEvent.pointerDown(resize, { pointerId: 2, clientX: 1170, clientY: 300 });
    fireEvent.pointerUp(stage, { pointerId: 2, clientX: 1170, clientY: 300 });
    await waitFor(() => expect(field).toHaveStyle({ left: "550px", width: "270px" }));
  });

  it("resizes an image with aspect lock and clears a cancelled pointer gesture", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(stageRect);

    await user.upload(screen.getByLabelText("Material file input"), new File(["image"], "resizable.png", { type: "image/png" }));
    await user.click(await screen.findByRole("button", { name: /Place as a separate element/ }));
    const image = await screen.findByRole("img", { name: "resizable.png" });
    const card = image.closest<HTMLElement>(".attachment-card")!;
    const resize = card.querySelector<HTMLButtonElement>(".resize-handle")!;
    const capture = vi.fn();
    resize.setPointerCapture = capture;

    fireEvent.pointerDown(resize, { pointerId: 3, clientX: 750, clientY: 830 });
    expect(capture).toHaveBeenCalledWith(3);
    fireEvent.pointerMove(stage, { pointerId: 3, clientX: 800, clientY: 870 });
    fireEvent.pointerCancel(stage, { pointerId: 3, clientX: 800, clientY: 870 });
    expect(card).toHaveStyle({ width: "350px", height: "280px" });

    fireEvent.pointerDown(resize, { pointerId: 4, clientX: 800, clientY: 870 });
    fireEvent.pointerMove(stage, { pointerId: 4, clientX: 850, clientY: 870, shiftKey: true });
    fireEvent.lostPointerCapture(stage, { pointerId: 4 });
    expect(card).toHaveStyle({ width: "400px", height: "320px" });
  });

  it("draws visibly above an imported image on a canvas", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openCaptureCanvas(user);
    const stage = screen.getByTestId("note-stage");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(stageRect);
    stage.setPointerCapture = vi.fn();

    await user.upload(screen.getByLabelText("Material file input"), new File(["image"], "canvas-reference.png", { type: "image/png" }));
    const image = await screen.findByRole("img", { name: "canvas-reference.png" });
    await user.click(screen.getByRole("button", { name: "Draw" }));

    fireEvent.pointerDown(image, { pointerId: 21, clientX: 260, clientY: 340 });
    fireEvent.pointerMove(stage, { pointerId: 21, clientX: 410, clientY: 420 });
    fireEvent.pointerUp(stage, { pointerId: 21, clientX: 410, clientY: 420 });

    const stroke = await waitFor(() => {
      const result = stage.querySelector<SVGPolylineElement>(".drawing-layer .drawing-stroke");
      expect(result).not.toBeNull();
      return result!;
    });
    expect(stroke.getAttribute("points")?.trim().split(/\s+/)).toHaveLength(2);
    expect(stroke.closest(".drawing-layer")).toBeInTheDocument();
  });

  it("renders an open Electric Ink lasso with a glow, particle trail, and live endpoint", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(stageRect);
    stage.setPointerCapture = vi.fn();

    await user.click(screen.getByRole("button", { name: "Lasso link" }));
    fireEvent.pointerDown(stage, { pointerId: 41, clientX: 120, clientY: 180 });
    fireEvent.pointerMove(stage, { pointerId: 41, clientX: 180, clientY: 140 });
    fireEvent.pointerMove(stage, { pointerId: 41, clientX: 260, clientY: 150 });
    fireEvent.pointerMove(stage, { pointerId: 41, clientX: 320, clientY: 220 });
    fireEvent.pointerMove(stage, { pointerId: 41, clientX: 300, clientY: 310 });
    fireEvent.pointerMove(stage, { pointerId: 41, clientX: 220, clientY: 350 });

    const preview = await screen.findByTestId("lasso-preview");
    expect(preview).toHaveAttribute("aria-hidden", "true");
    expect(preview.querySelector("polygon.lasso-ink-fill")).toBeInTheDocument();
    expect(preview.querySelectorAll("polyline.lasso-ink-glow, polyline.lasso-ink-stroke")).toHaveLength(2);
    expect(preview.querySelectorAll("circle.lasso-ink-particle").length).toBeGreaterThan(0);
    expect(preview.querySelector("circle.lasso-ink-endpoint-halo")).toBeInTheDocument();
    expect(preview.querySelector("circle.lasso-ink-endpoint")).toBeInTheDocument();
    expect(preview.querySelector("polygon[stroke-dasharray]")).not.toBeInTheDocument();
  });

  it("creates and edits canvas text above an imported image", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openCaptureCanvas(user);
    const stage = screen.getByTestId("note-stage");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(stageRect);
    stage.setPointerCapture = vi.fn();

    await user.upload(screen.getByLabelText("Material file input"), new File(["image"], "canvas-reference.png", { type: "image/png" }));
    const image = await screen.findByRole("img", { name: "canvas-reference.png" });
    await user.click(screen.getByRole("button", { name: "Text" }));

    const before = document.querySelectorAll('[data-testid^="object-"]').length;
    fireEvent.pointerDown(image, { pointerId: 22, clientX: 260, clientY: 340 });
    fireEvent.pointerUp(stage, { pointerId: 22, clientX: 260, clientY: 340 });

    await waitFor(() => expect(document.querySelectorAll('[data-testid^="object-"]')).toHaveLength(before + 1));
    const field = [...document.querySelectorAll<HTMLElement>('[data-testid^="object-"]')].at(-1)!;
    const editor = field.querySelector<HTMLElement>("[contenteditable=true]")!;
    fireEvent.pointerDown(editor, { pointerId: 23, clientX: 280, clientY: 360 });
    editor.focus();
    expect(editor).toHaveFocus();
    editor.innerHTML = "<div>Notes over media</div>";
    fireEvent.input(editor);
    await waitFor(() => expect(editor).toHaveTextContent("Notes over media"));
  });

  it("uses an explicit text-box interaction state so passive reading has no editing outline", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(stageRect);
    const field = screen.getByTestId("object-block-2");
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    expect(field).toHaveAttribute("data-text-box-state", "passive");

    fireEvent.focus(editor);
    expect(field).toHaveAttribute("data-text-box-state", "editing");
    fireEvent.blur(editor, { relatedTarget: stage });
    fireEvent.pointerDown(stage, { pointerId: 5, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(stage, { pointerId: 5, clientX: 20, clientY: 20 });
    await waitFor(() => expect(field).toHaveAttribute("data-text-box-state", "passive"));
  });

  it("drags through the invisible selected frame, ignores another pointer, and can resize again after cancellation", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(stageRect);
    const field = screen.getByTestId("object-block-2");
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    fireEvent.focus(editor);
    expect(field.querySelectorAll(".text-block-frame-edge")).toHaveLength(4);

    const frame = field.querySelector<HTMLElement>(".text-block-frame-edge.top")!;
    fireEvent.pointerDown(frame, { pointerId: 11, clientX: 160, clientY: 165 });
    fireEvent.pointerMove(stage, { pointerId: 12, clientX: 260, clientY: 165 });
    expect(field).toHaveStyle({ left: "82px" });
    fireEvent.pointerMove(stage, { pointerId: 11, clientX: 202, clientY: 165 });
    fireEvent.pointerUp(frame, { pointerId: 11, clientX: 202, clientY: 165 });
    await waitFor(() => expect(field).toHaveStyle({ left: "122px" }));

    const resize = field.querySelector<HTMLButtonElement>(".resize-handle")!;
    fireEvent.pointerDown(resize, { pointerId: 13, clientX: 774, clientY: 315 });
    fireEvent.pointerCancel(resize, { pointerId: 13, clientX: 774, clientY: 315 });
    fireEvent.focus(editor);
    fireEvent.pointerDown(resize, { pointerId: 14, clientX: 774, clientY: 315 });
    fireEvent.pointerMove(stage, { pointerId: 14, clientX: 804, clientY: 335 });
    fireEvent.lostPointerCapture(resize, { pointerId: 14 });
    expect(field).toHaveStyle({ width: "680px", height: "170px" });

    fireEvent.pointerDown(resize, { pointerId: 15, clientX: 804, clientY: 335 });
    fireEvent.pointerMove(stage, { pointerId: 15, clientX: 804, clientY: 295 });
    fireEvent.pointerUp(resize, { pointerId: 15, clientX: 804, clientY: 295 });
    await waitFor(() => expect(field).toHaveStyle({ width: "680px", height: "130px" }));
    expect(field.style.getPropertyValue("--field-overflow")).toBe("clip");
  });

  it("clears selection, editor focus, and passive chrome when clicking notebook whitespace", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const field = screen.getByTestId("object-block-2");
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    fireEvent.focus(editor);
    expect(field).toHaveAttribute("data-text-box-state", "editing");

    const scroll = document.querySelector<HTMLElement>(".notebook-scroll")!;
    fireEvent.pointerDown(scroll, { pointerId: 18, clientX: 4, clientY: 4 });

    await waitFor(() => expect(field).toHaveAttribute("data-text-box-state", "passive"));
    expect(field).not.toHaveClass("multi-selected");
    expect(field.querySelector(".text-block-frame")).toBeNull();
    expect(editor).not.toHaveFocus();
  });

  it("resizes again after clicking off and reselecting an existing text box", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(stageRect);
    const field = screen.getByTestId("object-block-2");
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];

    fireEvent.focus(editor);
    fireEvent.blur(editor, { relatedTarget: stage });
    fireEvent.pointerDown(stage, { pointerId: 31, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(stage, { pointerId: 31, clientX: 20, clientY: 20 });
    await waitFor(() => expect(field).toHaveAttribute("data-text-box-state", "passive"));

    fireEvent.pointerDown(editor, { pointerId: 32, clientX: 300, clientY: 220 });
    fireEvent.focus(editor);
    const resize = field.querySelector<HTMLButtonElement>(".resize-handle")!;
    const stopBeforeStage = (event: Event) => event.stopPropagation();
    field.addEventListener("pointermove", stopBeforeStage);
    fireEvent.pointerDown(resize, { pointerId: 33, clientX: 732, clientY: 315 });
    fireEvent.pointerMove(resize, { pointerId: 33, clientX: 692, clientY: 275 });
    fireEvent.pointerUp(resize, { pointerId: 33, clientX: 692, clientY: 275 });
    field.removeEventListener("pointermove", stopBeforeStage);

    await waitFor(() => expect(field).toHaveStyle({ width: "620px", height: "110px" }));
    expect(field.style.getPropertyValue("--field-overflow")).toBe("clip");
  });

  it("shrinks a rotated small-font text box below the media minimum with compact padding", async () => {
    const stored = structuredClone(starterWorkspace);
    const block = stored.notes[0].pages[0].blocks.find((item) => item.id === "block-2")!;
    Object.assign(block, { width: 100, height: 80, rotation: 45, fontSize: 8 });
    await workspaceStorage.saveWorkspace(stored);
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(stageRect);
    const field = screen.getByTestId("object-block-2");
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    fireEvent.focus(editor);

    const resize = field.querySelector<HTMLButtonElement>(".resize-handle")!;
    const radians = Math.PI / 4;
    const localDelta = { x: -100, y: -80 };
    const worldDelta = {
      x: localDelta.x * Math.cos(radians) - localDelta.y * Math.sin(radians),
      y: localDelta.x * Math.sin(radians) + localDelta.y * Math.cos(radians),
    };
    fireEvent.pointerDown(resize, { pointerId: 44, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(stage, { pointerId: 44, clientX: 300 + worldDelta.x, clientY: 300 + worldDelta.y, altKey: true });
    fireEvent.pointerUp(stage, { pointerId: 44, clientX: 300 + worldDelta.x, clientY: 300 + worldDelta.y, altKey: true });

    await waitFor(() => expect(field).toHaveStyle({ width: "40px", height: "32px" }));
    expect(field).toHaveClass("compact-text-block");
    expect(field.style.getPropertyValue("--field-padding-top")).toBe("4px");
    expect(field.style.getPropertyValue("--field-padding-left")).toBe("6px");
  });

  it("zooms coarse wheels and trackpad pinches around the pointer without losing rapid events", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openCaptureCanvas(user);

    const stage = screen.getByTestId("note-stage");
    const rect = { x: 100, y: 80, left: 100, top: 80, right: 1000, bottom: 680, width: 900, height: 600, toJSON: () => ({}) };
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(rect);
    const world = document.querySelector<HTMLElement>(".canvas-world")!;
    const viewport = () => {
      const match = world.style.transform.match(/translate\(([-\d.]+)px,([-\d.]+)px\) scale\(([-\d.]+)\)/);
      if (!match) throw new Error(`Unexpected canvas transform: ${world.style.transform}`);
      return { panX: Number(match[1]), panY: Number(match[2]), zoom: Number(match[3]) };
    };
    const pointer = { x: 460, y: 320 };
    const before = viewport();
    const anchoredWorld = {
      x: (pointer.x - rect.left - before.panX) / before.zoom,
      y: (pointer.y - rect.top - before.panY) / before.zoom,
    };
    const coarseWheel = () => new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: -120, clientX: pointer.x, clientY: pointer.y });

    let first!: WheelEvent;
    let second!: WheelEvent;
    act(() => {
      first = coarseWheel();
      second = coarseWheel();
      stage.dispatchEvent(first);
      stage.dispatchEvent(second);
    });
    await waitFor(() => expect(viewport().zoom).toBeGreaterThan(before.zoom));
    const afterWheel = viewport();
    expect(first.defaultPrevented).toBe(true);
    expect(second.defaultPrevented).toBe(true);
    expect(afterWheel.zoom).toBeCloseTo(before.zoom * Math.exp(.24) * Math.exp(.24), 8);
    expect(rect.left + afterWheel.panX + anchoredWorld.x * afterWheel.zoom).toBeCloseTo(pointer.x, 8);
    expect(rect.top + afterWheel.panY + anchoredWorld.y * afterWheel.zoom).toBeCloseTo(pointer.y, 8);

    const beforePinch = viewport();
    fireEvent.wheel(stage, { ctrlKey: true, deltaY: -10, clientX: pointer.x, clientY: pointer.y });
    await waitFor(() => expect(viewport().zoom).toBeGreaterThan(beforePinch.zoom));

    const beforePan = viewport();
    const fineScroll = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaX: 3, deltaY: 8, clientX: pointer.x, clientY: pointer.y });
    stage.dispatchEvent(fineScroll);
    await waitFor(() => expect(viewport().panY).toBeCloseTo(beforePan.panY - 8, 8));
    expect(viewport().zoom).toBe(beforePan.zoom);
    expect(fineScroll.defaultPrevented).toBe(true);

    const zoomInput = screen.getByRole("spinbutton", { name: "Canvas zoom percentage" });
    const viewportCenter = { x: rect.width / 2, y: rect.height / 2 };
    const beforeButtonZoom = viewport();
    const buttonCenterWorld = {
      x: (viewportCenter.x - beforeButtonZoom.panX) / beforeButtonZoom.zoom,
      y: (viewportCenter.y - beforeButtonZoom.panY) / beforeButtonZoom.zoom,
    };
    await user.click(screen.getByRole("button", { name: "Open zoom controls" }));
    const slider = screen.getByRole("slider", { name: "Canvas zoom controls slider" });
    fireEvent.input(slider, { target: { value: String(Math.round(beforeButtonZoom.zoom * 100) + 10) } });
    await waitFor(() => expect(viewport().zoom).toBeGreaterThan(beforeButtonZoom.zoom));
    expect(viewportCenter.x - viewport().panX).toBeCloseTo(buttonCenterWorld.x * viewport().zoom, 8);
    expect(viewportCenter.y - viewport().panY).toBeCloseTo(buttonCenterWorld.y * viewport().zoom, 8);

    const beforeExactZoom = viewport();
    const centerWorld = {
      x: (viewportCenter.x - beforeExactZoom.panX) / beforeExactZoom.zoom,
      y: (viewportCenter.y - beforeExactZoom.panY) / beforeExactZoom.zoom,
    };
    fireEvent.change(zoomInput, { target: { value: "250" } });
    fireEvent.blur(zoomInput);
    await waitFor(() => expect(zoomInput).toHaveValue(250));
    expect(viewportCenter.x - viewport().panX).toBeCloseTo(centerWorld.x * viewport().zoom, 8);
    expect(viewportCenter.y - viewport().panY).toBeCloseTo(centerWorld.y * viewport().zoom, 8);
    const clamped = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: -120, clientX: pointer.x, clientY: pointer.y });
    stage.dispatchEvent(clamped);
    expect(viewport().zoom).toBe(2.5);
    expect(clamped.defaultPrevented).toBe(true);
  });
});
