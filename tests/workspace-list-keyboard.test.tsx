import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { starterWorkspace } from "../app/starter-workspace";
import { Workspace, workspaceStorage } from "../app/workspace";

describe("workspace list indentation", () => {
  beforeEach(async () => {
    await workspaceStorage.clearWorkspace(true);
    window.localStorage.clear();
    window.getSelection()?.removeAllRanges();
  });

  it.each([
    ["notebook", "ul"],
    ["notebook", "ol"],
    ["canvas", "ul"],
    ["canvas", "ol"],
  ] as const)("saves, undoes, redoes, and reloads a nested %s %s point", async (mode, type) => {
    const workspace = structuredClone(starterWorkspace);
    const note = workspace.notes.find((note) => note.id === "systems-note")!;
    note.mode = mode;
    const originalHtml = `<${type}><li>Parent</li><li>Child</li></${type}>`;
    note.pages[0].blocks.find((block) => block.id === "block-2")!.html = originalHtml;
    await workspaceStorage.saveWorkspace(workspace);
    const user = userEvent.setup();
    const view = render(<Workspace />);
    await user.dblClick(await screen.findByTestId("note-systems-note"));
    const editor = within(screen.getByTestId("object-block-2")).getByRole("textbox", { name: "body text block" });
    await user.click(editor);
    act(() => {
      const range = document.createRange();
      range.setStart(editor.querySelectorAll("li")[1].firstChild!, 2);
      range.collapse(true);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    await user.keyboard("{Tab}");
    expect(editor).toHaveFocus();
    expect(editor.querySelector(`${type} > li > ${type} > li`)).toHaveTextContent("Child");
    const nestedHtml = editor.innerHTML;
    await user.keyboard("{Escape}{Escape}l");
    expect(screen.getByTestId("tool-lasso")).toHaveAttribute("aria-pressed", "true");
    const savedHtml = async () => {
      const result = await workspaceStorage.loadWorkspace(starterWorkspace);
      return result.workspace.notes.find((note) => note.id === "systems-note")!.pages[0].blocks.find((block) => block.id === "block-2")!.html;
    };
    await waitFor(async () => expect(await savedHtml()).toBe(nestedHtml));

    await user.keyboard("{Control>}z{/Control}");
    expect(editor.innerHTML).toBe(originalHtml);
    await user.keyboard("{Control>}{Shift>}z{/Shift}{/Control}");
    expect(editor.innerHTML).toBe(nestedHtml);
    await waitFor(async () => expect(await savedHtml()).toBe(nestedHtml));
    view.unmount();
    render(<Workspace />);
    const reloaded = await screen.findByTestId("object-block-2");
    expect(within(reloaded).getByRole("textbox", { name: "body text block" }).innerHTML).toBe(nestedHtml);
  });
});
