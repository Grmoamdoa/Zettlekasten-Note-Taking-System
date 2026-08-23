import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Workspace, workspaceStorage } from "../app/workspace";
import { DEFAULT_ARROW_GEOMETRY, ensureWorkspaceDefaults } from "../app/workspace-model";
import { starterWorkspace } from "../app/starter-workspace";

const openSystemNote = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByRole("navigation", { name: "Current location" });
  if (!screen.queryByRole("complementary", { name: "Workspace" })) await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  await user.dblClick(screen.getByTestId("note-systems-note"));
};

describe("Shape tool", () => {
  beforeEach(async () => {
    await workspaceStorage.clearWorkspace(true);
    window.localStorage.clear();
  });

  it("defaults malformed arrow metadata while preserving legacy shape callouts", () => {
    expect(DEFAULT_ARROW_GEOMETRY.tail.x).toBe(DEFAULT_ARROW_GEOMETRY.bend.x);
    expect(DEFAULT_ARROW_GEOMETRY.bend.y).toBe(DEFAULT_ARROW_GEOMETRY.tip.y);
    expect(DEFAULT_ARROW_GEOMETRY.tail.y).toBeGreaterThan(DEFAULT_ARROW_GEOMETRY.bend.y);
    expect(DEFAULT_ARROW_GEOMETRY.tip.x).toBeGreaterThan(DEFAULT_ARROW_GEOMETRY.bend.x);

    const workspace = structuredClone(starterWorkspace);
    const page = workspace.notes[0].pages[0];
    page.blocks.push({
      id: "arrow-default",
      type: "shape",
      kind: "shape",
      html: "",
      x: 10,
      y: 10,
      width: 200,
      height: 120,
      rotation: 15,
      shapeType: "arrow",
      arrow: { tail: { x: -4, y: 2 }, bend: { x: Number.NaN, y: .5 }, tip: { x: .9, y: 8 } },
    });
    const normalized = ensureWorkspaceDefaults(workspace);
    const arrow = normalized.notes[0].pages[0].blocks.find((block) => block.id === "arrow-default")!;
    expect(arrow.shapeType).toBe("arrow");
    expect(arrow.arrow).toEqual({
      tail: { x: 0, y: 1 },
      bend: { x: DEFAULT_ARROW_GEOMETRY.bend.x, y: .5 },
      tip: { x: .9, y: 1 },
    });

    const legacy = normalized.notes.find((note) => note.id === "capture-note")!.pages[0].blocks[0];
    expect(legacy.shapeType).toBeUndefined();
    expect(legacy.kind).toBe("callout");
    expect(legacy.html).toContain("Start anywhere");
  });

  it("reveals one four-option rail and creates a persisted primitive shape", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);

    const stage = screen.getByTestId("note-stage");
    Object.defineProperty(stage, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ x: 0, y: 0, left: 0, top: 0, right: 820, bottom: 1060, width: 820, height: 1060, toJSON: () => ({}) }),
    });
    await user.click(screen.getByRole("button", { name: "Shape" }));

    const rail = screen.getByRole("toolbar", { name: "Shape options" });
    expect(within(rail).getAllByRole("button")).toHaveLength(4);
    expect(within(rail).getByRole("button", { name: "Choose circle shape" })).toBeInTheDocument();
    expect(within(rail).getByRole("button", { name: "Choose square shape" })).toBeInTheDocument();
    expect(within(rail).getByRole("button", { name: "Choose triangle shape" })).toBeInTheDocument();
    expect(within(rail).getByRole("button", { name: "Choose arrow shape" })).toBeInTheDocument();

    await user.click(within(rail).getByRole("button", { name: "Choose circle shape" }));
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 250, clientY: 250 });
    const object = await screen.findAllByTestId(/^object-shape-/).then((items) => items.at(-1)!);
    expect(object.querySelector(".shape-primitive-circle")).toBeInTheDocument();
    expect(screen.queryByRole("toolbar", { name: "Shape options" })).not.toBeInTheDocument();

    await waitFor(async () => {
      const loaded = await workspaceStorage.loadWorkspace(starterWorkspace);
      expect(loaded.workspace.notes.flatMap((note) => note.pages.flatMap((page) => page.blocks)).some((block) => block.shapeType === "circle")).toBe(true);
    });
  });

  it("exposes direct arrow handles with pointer and keyboard manipulation", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");
    Object.defineProperty(stage, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ x: 0, y: 0, left: 0, top: 0, right: 820, bottom: 1060, width: 820, height: 1060, toJSON: () => ({}) }),
    });

    await user.click(screen.getByRole("button", { name: "Shape" }));
    await user.click(screen.getByRole("button", { name: "Choose arrow shape" }));
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 300, clientY: 300 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 300, clientY: 300 });
    expect(screen.queryByTestId(/^object-shape-/)).not.toBeInTheDocument();
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 420, clientY: 360 });
    expect(screen.getByTestId("note-stage").querySelector(".pending-arrow-preview")).toBeInTheDocument();
    fireEvent.pointerDown(stage, { pointerId: 2, clientX: 500, clientY: 400 });
    fireEvent.pointerUp(stage, { pointerId: 2, clientX: 500, clientY: 400 });
    const object = await screen.findAllByTestId(/^object-shape-/).then((items) => items.at(-1)!);
    const tail = within(object).getByRole("button", { name: "Move arrow tail" });
    expect(object.querySelector(".shape-arrowhead")).toBeInTheDocument();
    expect(within(object).queryByRole("button", { name: "Move arrow bend" })).not.toBeInTheDocument();
    const objectId = object.getAttribute("data-testid")?.replace("object-", "");
    let original = undefined as Awaited<ReturnType<typeof workspaceStorage.loadWorkspace>>["workspace"]["notes"][number]["pages"][number]["blocks"][number] | undefined;
    await waitFor(async () => {
      const loaded = await workspaceStorage.loadWorkspace(starterWorkspace);
      original = loaded.workspace.notes.flatMap((note) => note.pages.flatMap((page) => page.blocks)).find((block) => block.id === objectId);
      expect(original?.arrow?.bend).toBeUndefined();
    });

    fireEvent.pointerDown(tail, { pointerId: 2, clientX: 338, clientY: 408 });
    fireEvent.pointerMove(tail, { pointerId: 2, clientX: 450, clientY: 450 });
    fireEvent.pointerUp(tail, { pointerId: 2, clientX: 450, clientY: 450 });
    fireEvent.keyDown(within(object).getByRole("button", { name: "Move arrow tip" }), { key: "ArrowRight" });

    const shaft = within(object).getByTestId(`arrow-shaft-hit-${objectId}`);
    fireEvent.pointerDown(shaft, { pointerId: 3, clientX: 400, clientY: 350 });
    fireEvent.pointerMove(stage, { pointerId: 3, clientX: 420, clientY: 380 });
    fireEvent.pointerUp(stage, { pointerId: 3, clientX: 420, clientY: 380 });
    expect(within(object).getByRole("button", { name: "Move arrow bend" })).toBeInTheDocument();
    await waitFor(async () => {
      const loaded = await workspaceStorage.loadWorkspace(starterWorkspace);
      const saved = loaded.workspace.notes.flatMap((note) => note.pages.flatMap((page) => page.blocks)).find((block) => block.id === objectId);
      expect(saved?.arrow?.bend).toBeDefined();
    }, { timeout: 3000 });

    await user.keyboard("{Meta>}z{/Meta}");
    await waitFor(() => expect(within(screen.getByTestId(`object-${objectId}`)).queryByRole("button", { name: "Move arrow bend" })).not.toBeInTheDocument());
  });

  it("turns every lasso-linked primitive blue while leaving an outside shape unlinked", async () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.notes[0].pages[0].blocks = [
      { id: "linked-circle", type: "shape", kind: "shape", html: "", x: 100, y: 650, width: 170, height: 170, rotation: 0, shapeType: "circle" },
      { id: "linked-square", type: "shape", kind: "shape", html: "", x: 320, y: 650, width: 170, height: 170, rotation: 0, shapeType: "square" },
      { id: "linked-triangle", type: "shape", kind: "shape", html: "", x: 540, y: 650, width: 170, height: 170, rotation: 0, shapeType: "triangle" },
      { id: "linked-arrow", type: "shape", kind: "shape", html: "", x: 120, y: 860, width: 240, height: 150, rotation: 0, shapeType: "arrow", arrow: structuredClone(DEFAULT_ARROW_GEOMETRY) },
      { id: "unlinked-circle", type: "shape", kind: "shape", html: "", x: 735, y: 800, width: 80, height: 80, rotation: 0, shapeType: "circle" },
    ];
    await workspaceStorage.saveWorkspace(workspace);

    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");
    Object.defineProperty(stage, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ x: 0, y: 0, left: 0, top: 0, right: 820, bottom: 1060, width: 820, height: 1060, toJSON: () => ({}) }),
    });
    Object.defineProperty(stage, "setPointerCapture", { configurable: true, value: vi.fn() });

    expect(screen.getByTestId("object-linked-circle")).not.toHaveClass("linked-object");
    expect(screen.getByTestId("object-linked-square")).not.toHaveClass("linked-object");
    expect(screen.getByTestId("object-linked-triangle")).not.toHaveClass("linked-object");
    expect(screen.getByTestId("object-linked-arrow")).not.toHaveClass("linked-object");
    expect(screen.getByTestId("object-unlinked-circle")).not.toHaveClass("linked-object");

    await user.click(screen.getByRole("button", { name: "Lasso link" }));
    fireEvent.pointerDown(stage, { pointerId: 7, clientX: 60, clientY: 600, button: 0 });
    fireEvent.pointerMove(stage, { pointerId: 7, clientX: 730, clientY: 600 });
    fireEvent.pointerMove(stage, { pointerId: 7, clientX: 730, clientY: 1040 });
    fireEvent.pointerMove(stage, { pointerId: 7, clientX: 60, clientY: 1040 });
    fireEvent.pointerMove(stage, { pointerId: 7, clientX: 60, clientY: 600 });
    fireEvent.pointerUp(stage, { pointerId: 7, clientX: 60, clientY: 600 });

    const dialog = await screen.findByRole("dialog", { name: "Choose a destination" });
    await user.click(within(dialog).getAllByRole("button", { name: /Source material & excerpts/ })[0]);

    await waitFor(() => {
      ["linked-circle", "linked-square", "linked-triangle", "linked-arrow"].forEach((id) => {
        expect(screen.getByTestId(`object-${id}`)).toHaveClass("linked-object");
      });
      expect(screen.getByTestId("object-unlinked-circle")).not.toHaveClass("linked-object");
    });

    expect(screen.getByTestId("object-linked-circle").querySelector(".shape-primitive-svg ellipse")).toBeInTheDocument();
    expect(screen.getByTestId("object-linked-square").querySelector(".shape-primitive-svg rect")).toBeInTheDocument();
    expect(screen.getByTestId("object-linked-triangle").querySelector(".shape-primitive-svg polygon")).toBeInTheDocument();
    expect(screen.getByTestId("object-linked-arrow").querySelector(".shape-primitive-svg path")).toBeInTheDocument();
  });

  it("keeps primitive shapes visible and linked-blue in Focus Preview", async () => {
    const workspace = structuredClone(starterWorkspace);
    const sourcePage = workspace.notes.find((note) => note.id === "systems-note")!.pages.find((page) => page.id === "systems-1")!;
    const targetPage = workspace.notes.find((note) => note.id === "source-note")!.pages.find((page) => page.id === "source-1")!;
    sourcePage.blocks.push({ id: "preview-source-arrow", type: "shape", kind: "shape", html: "", x: 100, y: 700, width: 240, height: 150, rotation: 0, shapeType: "arrow", arrow: structuredClone(DEFAULT_ARROW_GEOMETRY) });
    sourcePage.blocks.push({ id: "preview-source-text", type: "text", kind: "body", html: "Linked text", x: 100, y: 500, width: 240, height: 80, rotation: 0 });
    targetPage.blocks.push(
      { id: "preview-target-circle", type: "shape", kind: "shape", html: "", x: 100, y: 420, width: 120, height: 120, rotation: 0, shapeType: "circle" },
      { id: "preview-target-square", type: "shape", kind: "shape", html: "", x: 260, y: 420, width: 120, height: 120, rotation: 0, shapeType: "square" },
      { id: "preview-target-triangle", type: "shape", kind: "shape", html: "", x: 420, y: 420, width: 120, height: 120, rotation: 0, shapeType: "triangle" },
      { id: "preview-target-arrow", type: "shape", kind: "shape", html: "", x: 600, y: 420, width: 180, height: 120, rotation: 0, shapeType: "arrow", arrow: structuredClone(DEFAULT_ARROW_GEOMETRY) },
    );
    workspace.links.push({
      id: "preview-source-arrow-link",
      source: { kind: "shape", id: "preview-source-arrow", noteId: "systems-note", pageId: "systems-1" },
      target: { kind: "shape", id: "preview-target-arrow", noteId: "source-note", pageId: "source-1" },
      label: "Preview target arrow",
      context: "Linked arrow preview",
      createdAt: "2026-08-16T00:00:00.000Z",
    });
    workspace.links.push({
      id: "preview-source-text-link",
      source: { kind: "text", id: "preview-source-text", noteId: "systems-note", pageId: "systems-1" },
      target: { kind: "shape", id: "preview-target-circle", noteId: "source-note", pageId: "source-1" },
      label: "Preview target text",
      context: "Linked text preview",
      createdAt: "2026-08-16T00:00:00.000Z",
    });
    ["preview-target-circle", "preview-target-square", "preview-target-triangle", "preview-target-arrow"].forEach((id, index) => {
      workspace.links.push({
        id: `preview-target-outgoing-${index}`,
        source: { kind: "shape", id, noteId: "source-note", pageId: "source-1" },
        target: { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" },
        label: "Working premise",
        context: "Linked primitive preview",
        createdAt: "2026-08-16T00:00:00.000Z",
      });
    });
    await workspaceStorage.saveWorkspace(workspace);

    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    const linkedArrow = await screen.findByTestId("object-preview-source-arrow");
    expect(linkedArrow).toHaveAttribute("role", "link");
    expect(linkedArrow).toHaveAttribute("tabindex", "0");
    expect(linkedArrow.querySelector(".link-cue")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open linked object: Preview target text" })).toBeInTheDocument();
    fireEvent.keyDown(linkedArrow, { key: "Enter", shiftKey: true });

    const preview = await screen.findByRole("dialog", { name: /Link preview/ });
    expect(preview.querySelector(".focus-preview-primitive-circle .shape-primitive-svg ellipse")).toBeInTheDocument();
    expect(preview.querySelector(".focus-preview-primitive-square .shape-primitive-svg rect")).toBeInTheDocument();
    expect(preview.querySelector(".focus-preview-primitive-triangle .shape-primitive-svg polygon")).toBeInTheDocument();
    const focusedArrow = preview.querySelector(".focus-preview-block.focused.focus-preview-primitive-arrow");
    expect(focusedArrow).toBeInTheDocument();
    expect(focusedArrow).toHaveClass("linked-object");
    expect(focusedArrow?.querySelector(".shape-primitive-svg path")).toBeInTheDocument();
    expect(focusedArrow?.querySelector(".shape-arrowhead")).toBeInTheDocument();
  });

});
