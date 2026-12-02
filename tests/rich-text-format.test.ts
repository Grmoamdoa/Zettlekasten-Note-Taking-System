import { describe, expect, it } from "vitest";
import { changeListIndentAtRange, enterInListAtRange, formatElementAtRange, inlineCaretRangeAtBoundary, listTypeAtRange, toggleListAtRange } from "../app/rich-text-format";

const collapsedRange = (node: Node, offset = 0) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  return range;
};

describe("rich-text list formatting", () => {
  it("recovers inline context from a collapsed caret after a styled boundary", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<strong><em>Both</em></strong>";
    const boundaryRange = collapsedRange(editor, 1);

    expect(formatElementAtRange(editor, boundaryRange).closest("strong")).toBe(editor.querySelector("strong"));
    expect(formatElementAtRange(editor, boundaryRange).closest("em")).toBe(editor.querySelector("em"));

    const normalized = inlineCaretRangeAtBoundary(editor, boundaryRange);
    expect(normalized.startContainer).toBe(editor.querySelector("em")!.firstChild);
    expect(normalized.startOffset).toBe("Both".length);
  });

  it("turns the caret paragraph into a list, swaps its type, and toggles it off", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<div>One paragraph</div><div>Another paragraph</div>";
    const text = editor.firstElementChild!.firstChild!;
    const range = collapsedRange(text, 4);

    const unorderedRange = toggleListAtRange(editor, range, "ul")!;
    expect(editor.innerHTML).toBe("<ul><li>One paragraph</li></ul><div>Another paragraph</div>");
    expect(listTypeAtRange(editor, unorderedRange)).toBe("ul");

    const orderedRange = toggleListAtRange(editor, unorderedRange, "ol")!;
    expect(editor.innerHTML).toBe("<ol><li>One paragraph</li></ol><div>Another paragraph</div>");
    expect(listTypeAtRange(editor, orderedRange)).toBe("ol");

    const plainRange = toggleListAtRange(editor, orderedRange, "ol")!;
    expect(editor.innerHTML).toBe("<div>One paragraph</div><div>Another paragraph</div>");
    expect(listTypeAtRange(editor, plainRange)).toBeNull();
  });

  it("turns every paragraph intersecting a range into one list chain", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<div>First line</div><div>Second line</div><div>Third line</div>";
    const range = document.createRange();
    range.setStart(editor.children[0].firstChild!, 2);
    range.setEnd(editor.children[1].firstChild!, 7);

    expect(toggleListAtRange(editor, range, "ul")).not.toBeNull();
    expect(editor.innerHTML).toBe("<ul><li>First line</li><li>Second line</li></ul><div>Third line</div>");
  });

  it("creates an empty prospective list item before any text exists", () => {
    const editor = document.createElement("div");
    const range = collapsedRange(editor, 0);

    const nextRange = toggleListAtRange(editor, range, "ul")!;

    expect(editor.innerHTML).toBe("<ul><li><br></li></ul>");
    expect(listTypeAtRange(editor, nextRange)).toBe("ul");
    expect(nextRange.startContainer).toBe(editor.querySelector("li"));
    expect(nextRange.startOffset).toBe(0);
  });

  it("splits a populated list item at the caret to continue the list", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>First item tail</li></ul>";
    const text = editor.querySelector("li")!.firstChild!;
    const nextRange = enterInListAtRange(editor, collapsedRange(text, 10))!;

    expect(editor.innerHTML).toBe("<ul><li>First item</li><li> tail</li></ul>");
    expect(nextRange.startContainer).toBe(editor.querySelectorAll("li")[1]);
    expect(nextRange.startOffset).toBe(0);
  });

  it("continues the preceding item when the browser reports a caret between list children", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>First</li><li>Second</li></ul>";
    const list = editor.querySelector("ul")!;
    const nextRange = enterInListAtRange(editor, collapsedRange(list, 1))!;

    expect(editor.innerHTML).toBe("<ul><li>First</li><li><br></li><li>Second</li></ul>");
    expect(nextRange.startContainer).toBe(editor.querySelectorAll("li")[1]);
    expect(nextRange.startOffset).toBe(0);
  });

  it("exits an empty list item into a normal block and preserves following items", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>First</li><li><br></li><li>Following</li></ul>";
    const emptyItem = editor.querySelectorAll("li")[1];
    const nextRange = enterInListAtRange(editor, collapsedRange(emptyItem, 0))!;

    expect(editor.innerHTML).toBe("<ul><li>First</li></ul><div><br></div><ul><li>Following</li></ul>");
    expect(nextRange.startContainer).toBe(editor.querySelector("div"));
  });

  it("indents a new list item beneath its preceding point and outdents it again", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ol><li>Parent point</li><li><br></li></ol>";
    const emptyItem = editor.querySelectorAll("li")[1];
    const range = collapsedRange(emptyItem, 0);

    const nestedRange = changeListIndentAtRange(editor, range, "indent")!;
    expect(editor.innerHTML).toBe("<ol><li>Parent point<ol><li><br></li></ol></li></ol>");
    expect(nestedRange.startContainer).toBe(emptyItem);

    const restoredRange = changeListIndentAtRange(editor, nestedRange, "outdent")!;
    expect(editor.innerHTML).toBe("<ol><li>Parent point</li><li><br></li></ol>");
    expect(restoredRange.startContainer).toBe(emptyItem);
  });

  it("leaves Tab available when a list item has no valid nesting target", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>First point</li></ul>";
    const text = editor.querySelector("li")!.firstChild!;

    expect(changeListIndentAtRange(editor, collapsedRange(text, 3), "indent")).toBeNull();
    expect(changeListIndentAtRange(editor, collapsedRange(text, 3), "outdent")).toBeNull();
    expect(editor.innerHTML).toBe("<ul><li>First point</li></ul>");
  });
});
