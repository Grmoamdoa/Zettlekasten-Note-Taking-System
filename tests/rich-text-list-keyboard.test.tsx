import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { RichTextBlock, sanitizeRichText } from "../app/rich-text-block";

function ControlledEditor({ html, multiline = true }: { html: string; multiline?: boolean }) {
  const [value, setValue] = useState(html);
  return <>
    <button>Before editor</button>
    <RichTextBlock id="list-keyboard" html={value} label="List entry" className="rich-editor" onChange={setValue} multiline={multiline} />
    <button>After editor</button>
  </>;
}

const caretIn = (node: Node, offset = 0) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
};

const textBeforeCaret = (item: HTMLElement) => {
  const selection = window.getSelection()!;
  const before = document.createRange();
  before.selectNodeContents(item);
  before.setEnd(selection.anchorNode!, selection.anchorOffset);
  return before.toString();
};

describe("list indentation keyboard editing", () => {
  it.each(["ul", "ol"] as const)("indents and outdents a %s row while preserving its styled typing position", async (type) => {
    const user = userEvent.setup();
    render(<ControlledEditor html={`<${type}><li>Parent</li><li><strong>Second</strong></li><li>Last</li></${type}>`} />);
    const editor = screen.getByRole("textbox", { name: "List entry" });
    await user.click(editor);
    caretIn(editor.querySelector("strong")!.firstChild!, 3);
    await user.keyboard("{Tab}");
    const child = editor.querySelector<HTMLLIElement>(`${type} > li > ${type} > li`)!;
    expect(child).not.toBeNull();
    expect(child.querySelector("strong")).toHaveTextContent("Second");
    expect(editor).toHaveFocus();
    expect(textBeforeCaret(child)).toBe("Sec");
    await user.keyboard("x");
    expect(child.querySelector("strong")).toHaveTextContent("Secxond");
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(editor.querySelector(`${type} ${type}`)).toBeNull();
    expect(editor.querySelectorAll(`${type} > li`)).toHaveLength(3);
    expect(editor.querySelector("strong")).toHaveTextContent("Secxond");
    expect(textBeforeCaret(editor.querySelectorAll<HTMLLIElement>(`${type} > li`)[1])).toBe("Secx");
    expect(editor).toHaveFocus();
  });

  it.each(["ul", "ol"] as const)("nests an empty new %s point and continues at the same level with Enter", async (type) => {
    const user = userEvent.setup();
    render(<ControlledEditor html={`<${type}><li>Parent</li><li><br></li></${type}>`} />);
    const editor = screen.getByRole("textbox", { name: "List entry" });
    await user.click(editor);
    caretIn(editor.querySelectorAll("li")[1], 0);
    await user.keyboard("{Tab}Child{Enter}Sibling");
    expect([...editor.querySelectorAll(`${type} > li > ${type} > li`)].map((item) => item.textContent)).toEqual(["Child", "Sibling"]);
    expect(editor).toHaveFocus();
  });

  it("keeps an indented first point through sanitization and removes the markerless parent on outdent", async () => {
    const user = userEvent.setup();
    render(<ControlledEditor html="<ul><li>First</li></ul>" />);
    const editor = screen.getByRole("textbox", { name: "List entry" });
    await user.click(editor);
    caretIn(editor.querySelector("li")!.firstChild!, 2);
    await user.keyboard("{Tab}");
    expect(editor.querySelector("li.list-indent-placeholder > ul > li")).toHaveTextContent("First");
    expect(sanitizeRichText(editor.innerHTML)).toBe(editor.innerHTML);
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(editor.innerHTML).toBe("<ul><li>First</li></ul>");
    expect(editor).toHaveFocus();
  });

  it("moves the selected adjacent rows together without losing the selection", async () => {
    const user = userEvent.setup();
    render(<ControlledEditor html="<ul><li>Parent</li><li>Second</li><li>Third</li><li>Last</li></ul>" />);
    const editor = screen.getByRole("textbox", { name: "List entry" });
    await user.click(editor);
    const items = editor.querySelectorAll("li");
    const range = document.createRange();
    range.setStart(items[1].firstChild!, 2);
    range.setEnd(items[2].firstChild!, 3);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    const selectedText = range.toString();
    await user.keyboard("{Tab}");
    expect([...editor.querySelectorAll("ul > li > ul > li")].map((item) => item.textContent)).toEqual(["Second", "Third"]);
    expect(window.getSelection()!.toString()).toBe(selectedText);
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(editor.querySelector("ul ul")).toBeNull();
    expect(window.getSelection()!.toString()).toBe(selectedText);
  });

  it("keeps ordered-list counters when Shift+Tab splits a list and publishes sanitized HTML", async () => {
    const user = userEvent.setup();
    render(<ControlledEditor html='<ol start="4"><li value="7">First</li><li>Lift</li><li>Last</li></ol>' />);
    const editor = screen.getByRole("textbox", { name: "List entry" });
    await user.click(editor);
    caretIn(editor.querySelectorAll("li")[1].firstChild!, 2);
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(editor.querySelector('ol > li[value="7"]')).toHaveTextContent("First");
    expect(editor.querySelector('ol[start="9"] > li')).toHaveTextContent("Last");
    expect(editor.querySelector(":scope > div")).toHaveTextContent("Lift");
    expect(sanitizeRichText(editor.innerHTML)).toBe(editor.innerHTML);
    expect(editor).toHaveFocus();
  });

  it.each([false, true])("keeps ordinary Tab focus navigation outside lists (Shift: %s)", async (shift) => {
    const user = userEvent.setup();
    render(<ControlledEditor html="<div>Plain paragraph</div>" />);
    const editor = screen.getByRole("textbox", { name: "List entry" });
    await user.click(editor);
    caretIn(editor.firstChild!.firstChild!, 3);
    await user.keyboard(shift ? "{Shift>}{Tab}{/Shift}" : "{Tab}");
    expect(screen.getByRole("button", { name: shift ? "Before editor" : "After editor" })).toHaveFocus();
    expect(editor.innerHTML).toBe("<div>Plain paragraph</div>");
  });

  it("does not indent a single-line field, modified Tab, or an IME composition", () => {
    const view = render(<ControlledEditor html="<ul><li>One</li><li>Two</li></ul>" multiline={false} />);
    let editor = screen.getByRole("textbox", { name: "List entry" });
    caretIn(editor.querySelectorAll("li")[1].firstChild!, 1);
    expect(fireEvent.keyDown(editor, { key: "Tab" })).toBe(true);
    view.unmount();
    render(<ControlledEditor html="<ul><li>One</li><li>Two</li></ul>" />);
    editor = screen.getByRole("textbox", { name: "List entry" });
    caretIn(editor.querySelectorAll("li")[1].firstChild!, 1);
    for (const modifiers of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { isComposing: true }]) {
      expect(fireEvent.keyDown(editor, { key: "Tab", ...modifiers })).toBe(true);
    }
    expect(editor.querySelector("ul ul")).toBeNull();
  });

  it("does not let a delayed list-caret restore take focus back after leaving the editor", async () => {
    const user = userEvent.setup();
    render(<ControlledEditor html="<ul><li>Parent</li><li>Child</li></ul>" />);
    const editor = screen.getByRole("textbox", { name: "List entry" });
    await user.click(editor);
    caretIn(editor.querySelectorAll("li")[1].firstChild!, 2);
    const callbacks: FrameRequestCallback[] = [];
    const requestFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => callbacks.push(callback));
    try {
      fireEvent.keyDown(editor, { key: "Tab" });
      act(() => screen.getByRole("button", { name: "After editor" }).focus());
      await act(async () => { await Promise.resolve(); });
      act(() => callbacks.splice(0).forEach((callback) => callback(0)));
      expect(screen.getByRole("button", { name: "After editor" })).toHaveFocus();
    } finally {
      requestFrame.mockRestore();
    }
  });
});
