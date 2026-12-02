import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Workspace, workspaceStorage } from "../app/workspace";
import { starterWorkspace } from "../app/starter-workspace";

describe("leaving text editing with Escape", () => {
  beforeEach(async () => {
    await workspaceStorage.clearWorkspace(true);
    window.localStorage.clear();
    window.getSelection()?.removeAllRanges();
  });

  it.each([
    ["notebook", "caret", false],
    ["notebook", "highlight", false],
    ["notebook", "caret", true],
    ["notebook", "highlight", true],
    ["canvas", "caret", false],
    ["canvas", "highlight", false],
  ] as const)("releases the %s %s (continuous scroll: %s) so double Escape then L activates lasso", async (mode, selectionKind, continuousPageScroll) => {
    const workspace = structuredClone(starterWorkspace);
    const note = workspace.notes.find((note) => note.id === "systems-note")!;
    note.mode = mode;
    note.continuousPageScroll = continuousPageScroll;
    await workspaceStorage.saveWorkspace(workspace);
    const user = userEvent.setup();
    render(<Workspace />);
    await user.dblClick(await screen.findByTestId("note-systems-note"));
    const object = screen.getByTestId("object-block-2");
    const editor = within(object).getByRole("textbox", { name: "body text block" });
    await user.click(editor);
    const originalHtml = editor.innerHTML;
    const range = document.createRange();
    const text = editor.querySelector("div")!.firstChild!;
    range.setStart(text, 4);
    range.setEnd(text, selectionKind === "highlight" ? 10 : 4);
    act(() => {
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    expect(object).toHaveAttribute("data-text-box-state", "editing");
    expect(window.getSelection()?.rangeCount).toBe(1);

    await user.keyboard("{Escape}");
    expect(editor).toHaveFocus();
    expect(object).toHaveAttribute("data-text-box-state", "editing");
    expect(object).toHaveAttribute("data-text-box-highlighted", "false");
    expect(object.querySelector(".text-block-frame")).not.toBeInTheDocument();
    expect(within(object).queryByRole("button", { name: "Resize selected object" })).not.toBeInTheDocument();
    expect(window.getSelection()?.rangeCount).toBe(1);
    expect(window.getSelection()?.toString()).toBe(selectionKind === "highlight" ? text.textContent!.slice(4, 10) : "");
    await user.keyboard("{Escape}");
    expect(editor).not.toHaveFocus();
    expect(window.getSelection()?.rangeCount).toBe(0);
    expect(screen.getByTestId("note-stage")).toHaveFocus();
    // A delayed browser selectionchange must not resurrect the editor context.
    fireEvent(document, new Event("selectionchange"));
    expect(object).toHaveAttribute("data-text-box-state", "passive");
    await user.keyboard("l");
    expect(screen.getByTestId("tool-lasso")).toHaveAttribute("aria-pressed", "true");
    expect(editor.innerHTML).toBe(originalHtml);

    // Normal typing remains available after deliberately entering the box again.
    await user.keyboard("v");
    await user.click(editor);
    await user.keyboard("l");
    expect(editor).toHaveFocus();
    expect(screen.getByTestId("tool-lasso")).toHaveAttribute("aria-pressed", "false");
    expect(editor.innerHTML).not.toBe(originalHtml);
  });

  it("keeps the page focused after a pending list caret update runs", async () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.notes[0].pages[0].blocks.find((block) => block.id === "block-2")!.html = "<ul><li>First item</li></ul>";
    await workspaceStorage.saveWorkspace(workspace);
    const user = userEvent.setup();
    render(<Workspace />);
    await user.dblClick(await screen.findByTestId("note-systems-note"));
    const editor = within(screen.getByTestId("object-block-2")).getByRole("textbox", { name: "body text block" });
    await user.click(editor);
    const text = editor.querySelector("li")!.firstChild!;
    const range = document.createRange();
    range.setStart(text, text.textContent!.length);
    range.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    const callbacks: FrameRequestCallback[] = [];
    const requestFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => callbacks.push(callback));
    try {
      fireEvent.keyDown(editor, { key: "Enter" });
      expect(editor.querySelectorAll("li")).toHaveLength(2);
      fireEvent.keyDown(editor, { key: "Escape" });
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      await act(async () => { await Promise.resolve(); });
      act(() => callbacks.splice(0).forEach((callback) => callback(0)));
      expect(screen.getByTestId("note-stage")).toHaveFocus();
      expect(window.getSelection()?.rangeCount).toBe(0);
      await user.keyboard("l");
      expect(screen.getByTestId("tool-lasso")).toHaveAttribute("aria-pressed", "true");
      expect(editor).toHaveTextContent("First item");
    } finally {
      requestFrame.mockRestore();
    }
  });

  it("releases an editor after dismissing its link dialog with double Escape", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.dblClick(await screen.findByTestId("note-systems-note"));
    const editor = within(screen.getByTestId("object-block-2")).getByRole("textbox", { name: "body text block" });
    await user.click(editor);
    const originalHtml = editor.innerHTML;
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog", { name: "Choose a destination" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Choose a destination" })).not.toBeInTheDocument();
    expect(screen.getByTestId("note-stage")).toHaveFocus();
    await user.keyboard("{Escape}l");
    expect(screen.getByTestId("note-stage")).toHaveFocus();
    expect(screen.getByTestId("tool-lasso")).toHaveAttribute("aria-pressed", "true");
    expect(editor.innerHTML).toBe(originalHtml);
  });

  it("preserves and saves the current edit when Escape releases the caret", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.dblClick(await screen.findByTestId("note-systems-note"));
    const editor = within(screen.getByTestId("object-block-2")).getByRole("textbox", { name: "body text block" });
    await user.click(editor);
    const originalHtml = editor.innerHTML;
    fireEvent.input(editor, { target: { innerHTML: "<div>Keep this edit</div>" } });
    await user.keyboard("{Escape}{Escape}l");
    expect(screen.getByTestId("tool-lasso")).toHaveAttribute("aria-pressed", "true");
    expect(editor).toHaveTextContent("Keep this edit");
    await waitFor(async () => {
      const { workspace: saved } = await workspaceStorage.loadWorkspace(starterWorkspace);
      expect(saved.notes.find((note) => note.id === "systems-note")?.pages[0].blocks.find((block) => block.id === "block-2")?.html).toBe("<div>Keep this edit</div>");
    });
    await user.keyboard("{Control>}z{/Control}");
    expect(editor.innerHTML).toBe(originalHtml);
  });

  it("keeps typing after the first Escape and re-highlights on another click", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.dblClick(await screen.findByTestId("note-systems-note"));
    const object = screen.getByTestId("object-block-2");
    const editor = within(object).getByRole("textbox", { name: "body text block" });
    await user.click(editor);
    const originalText = editor.textContent!;
    await user.keyboard("{Escape}l");
    expect(editor).toHaveFocus();
    expect(object).toHaveAttribute("data-text-box-highlighted", "false");
    expect(editor.textContent?.length).toBe(originalText.length + 1);
    expect(screen.getByTestId("tool-lasso")).toHaveAttribute("aria-pressed", "false");

    await user.click(editor);
    expect(editor).toHaveFocus();
    expect(object).toHaveAttribute("data-text-box-highlighted", "true");
    expect(object.querySelector(".text-block-frame")).toBeInTheDocument();
    expect(within(object).getByRole("button", { name: "Resize selected object" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(editor).toHaveFocus();
    expect(object).toHaveAttribute("data-text-box-highlighted", "false");
    await user.keyboard("{Escape}l");
    expect(screen.getByTestId("tool-lasso")).toHaveAttribute("aria-pressed", "true");
  });

  it("does not treat holding Escape as a second press", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.dblClick(await screen.findByTestId("note-systems-note"));
    const editor = within(screen.getByTestId("object-block-2")).getByRole("textbox", { name: "body text block" });
    await user.click(editor);
    fireEvent.keyDown(editor, { key: "Escape" });
    fireEvent.keyDown(editor, { key: "Escape", repeat: true });
    expect(editor).toHaveFocus();
    fireEvent.keyDown(editor, { key: "Escape" });
    expect(screen.getByTestId("note-stage")).toHaveFocus();
  });

  it("leaves Escape to the input method during composition", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.dblClick(await screen.findByTestId("note-systems-note"));
    const object = screen.getByTestId("object-block-2");
    const editor = within(object).getByRole("textbox", { name: "body text block" });
    await user.click(editor);
    fireEvent.keyDown(editor, { key: "Escape", isComposing: true });
    expect(editor).toHaveFocus();
    expect(object).toHaveAttribute("data-text-box-highlighted", "true");
  });
});
