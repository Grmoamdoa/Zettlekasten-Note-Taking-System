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

  it("outdents an empty nested row on Enter while keeping trailing rows after it", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>Parent<ul><li><br></li><li>Nested sibling</li></ul></li></ul>";
    const empty = editor.querySelector("ul ul li")!;
    const nextRange = enterInListAtRange(editor, collapsedRange(empty, 0))!;

    expect(editor.innerHTML).toBe("<ul><li>Parent</li><li><br><ul><li>Nested sibling</li></ul></li></ul>");
    expect(nextRange.startContainer).toBe(empty);
  });

  it("outdents an empty nested row with its child subtree and keeps following rows in order", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>Parent<ul><li><br><ul><li>Child note</li></ul></li><li>Following nested row</li></ul></li></ul>";
    const empty = editor.querySelector("ul ul li")!;
    const nextRange = enterInListAtRange(editor, collapsedRange(empty, 0))!;

    expect(editor.innerHTML).toBe("<ul><li>Parent</li><li><br><ul><li>Child note</li><li>Following nested row</li></ul></li></ul>");
    expect(nextRange.startContainer).toBe(empty);
  });

  it("outdents a top-level empty row with its child subtree and keeps ordered trailing rows", () => {
    const editor = document.createElement("div");
    editor.innerHTML = '<ol start="3"><li>Before</li><li><br><ul><li>Child note</li></ul></li><li>After</li></ol>';
    const empty = editor.querySelectorAll("li")[1];
    const nextRange = enterInListAtRange(editor, collapsedRange(empty, 0))!;

    expect(editor.innerHTML).toBe('<ol start="3"><li>Before</li></ol><div><br><ul><li>Child note</li></ul></div><ol start="5"><li>After</li></ol>');
    expect(nextRange.startContainer).toBe(editor.querySelector("div"));
  });

  it("indents into a compatible child list and preserves inline markup, caret, and child lists", () => {
    const editor = document.createElement("div");
    editor.innerHTML = '<ul><li>Parent<ul class="nested"><li>Existing</li></ul></li><li><strong>Move me</strong><ul><li>Child</li></ul></li><li>After</li></ul>';
    const item = editor.querySelectorAll(":scope > ul > li")[1] as HTMLLIElement;
    const text = item.querySelector("strong")!.firstChild!;
    const moved = changeListIndentAtRange(editor, collapsedRange(text, 4), "indent")!;

    expect(editor.innerHTML).toBe('<ul><li>Parent<ul class="nested"><li>Existing</li><li><strong>Move me</strong><ul><li>Child</li></ul></li></ul></li><li>After</li></ul>');
    expect(moved.collapsed).toBe(true);
    expect(moved.startContainer.textContent).toBe("Move me");
    expect(moved.startOffset).toBe(4);
  });

  it("supports repeated first-row indent and removes empty placeholder rows on outdent", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li><em>First</em></li><li>Second</li></ul>";
    const text = editor.querySelector("em")!.firstChild!;
    let range = collapsedRange(text, 2);
    range = changeListIndentAtRange(editor, range, "indent")!;
    expect(editor.innerHTML).toBe('<ul><li class="list-indent-placeholder"><ul><li><em>First</em></li></ul></li><li>Second</li></ul>');
    range = changeListIndentAtRange(editor, range, "indent")!;
    expect(editor.querySelectorAll("li.list-indent-placeholder")).toHaveLength(2);
    range = changeListIndentAtRange(editor, range, "outdent")!;
    expect(editor.querySelectorAll("li.list-indent-placeholder")).toHaveLength(1);
    range = changeListIndentAtRange(editor, range, "outdent")!;
    expect(editor.innerHTML).toBe("<ul><li><em>First</em></li><li>Second</li></ul>");
    expect(range.collapsed).toBe(true);
    expect(range.startContainer.textContent).toBe("First");
    expect(range.startOffset).toBe(2);
  });

  it("outdents nested rows and attaches trailing siblings beneath the lifted item", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>Parent<ul><li>Lift me</li><li>Stay nested</li></ul></li><li>Following parent</li></ul>";
    const text = editor.querySelector("ul ul li")!.firstChild!;
    const range = changeListIndentAtRange(editor, collapsedRange(text, 2), "outdent")!;

    expect(editor.innerHTML).toBe("<ul><li>Parent</li><li>Lift me<ul><li>Stay nested</li></ul></li><li>Following parent</li></ul>");
    expect(range.collapsed).toBe(true);
    expect(range.startContainer.textContent).toBe("Lift me");
    expect(range.startOffset).toBe(2);
  });

  it("keeps trailing nested rows after the lifted item and preserves its existing child subtree", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>A<ul><li>B<ul><li>B child</li></ul></li><li>C</li><li>D</li></ul></li></ul>";
    const text = editor.querySelector("ul ul li")!.firstChild!;
    changeListIndentAtRange(editor, collapsedRange(text, 1), "outdent");

    expect(editor.innerHTML).toBe("<ul><li>A</li><li>B<ul><li>B child</li><li>C</li><li>D</li></ul></li></ul>");
  });

  it("splits ordered lists without losing attributes or the trailing numbering", () => {
    const editor = document.createElement("div");
    editor.innerHTML = '<ol start="4" class="steps"><li>First</li><li><strong>Lift</strong></li><li>Third</li></ol>';
    const text = editor.querySelectorAll("li")[1].querySelector("strong")!.firstChild!;
    const range = changeListIndentAtRange(editor, collapsedRange(text, 2), "outdent")!;

    expect(editor.innerHTML).toBe('<ol start="4" class="steps"><li>First</li></ol><div><strong>Lift</strong></div><ol start="6" class="steps"><li>Third</li></ol>');
    expect(range.collapsed).toBe(true);
    expect(range.startContainer.textContent).toBe("Lift");
    expect(range.startOffset).toBe(2);
  });

  it("continues reversed numbering after explicit list-item values", () => {
    const editor = document.createElement("div");
    editor.innerHTML = '<ol reversed start="10" class="steps"><li>Ten</li><li value="20">Twenty</li><li>Next</li><li>Last</li></ol>';
    const text = editor.querySelectorAll("li")[2].firstChild!;
    changeListIndentAtRange(editor, collapsedRange(text, 1), "outdent");

    expect(editor.innerHTML).toBe('<ol reversed="" start="10" class="steps"><li>Ten</li><li value="20">Twenty</li></ol><div>Next</div><ol reversed="" start="18" class="steps"><li>Last</li></ol>');
  });

  it("preserves the exact selected text range when both endpoints split one text node", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>Parent</li><li>Alpha beta</li></ul>";
    const text = editor.querySelectorAll("li")[1].firstChild!;
    const range = document.createRange();
    range.setStart(text, 6);
    range.setEnd(text, 10);

    const indented = changeListIndentAtRange(editor, range, "indent")!;
    expect(indented.toString()).toBe("beta");
    const outdented = changeListIndentAtRange(editor, indented, "outdent")!;
    expect(editor.innerHTML).toBe("<ul><li>Parent</li><li>Alpha beta</li></ul>");
    expect(outdented.toString()).toBe("beta");
    expect(outdented.startContainer).toBe(outdented.endContainer);
    expect(outdented.startOffset).toBe(6);
    expect(outdented.endOffset).toBe(10);
  });

  it("continues ordered numbering when Enter exits an empty top-level row", () => {
    const editor = document.createElement("div");
    editor.innerHTML = '<ol start="5" class="steps"><li>Five</li><li><br></li><li>Seven</li></ol>';
    const empty = editor.querySelectorAll("li")[1];
    enterInListAtRange(editor, collapsedRange(empty, 0));

    expect(editor.innerHTML).toBe('<ol start="5" class="steps"><li>Five</li></ol><div><br></div><ol start="7" class="steps"><li>Seven</li></ol>');
  });

  it("indents a selected run of adjacent rows together and leaves outside ranges untouched", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>Parent</li><li>Second</li><li>Third</li><li>Fourth</li></ul><div>Outside</div>";
    const list = editor.querySelector("ul")!;
    const range = document.createRange();
    range.setStart(list.children[1].firstChild!, 0);
    range.setEnd(list.children[2].firstChild!, 5);
    const changed = changeListIndentAtRange(editor, range, "indent")!;

    expect(editor.innerHTML).toBe("<ul><li>Parent<ul><li>Second</li><li>Third</li></ul></li><li>Fourth</li></ul><div>Outside</div>");
    expect(changed.toString()).toBe("SecondThird");
    const outside = collapsedRange(editor.querySelector("div")!.firstChild!);
    expect(changeListIndentAtRange(editor, outside, "indent")).toBeNull();
  });

  it("does not include a following row when the selection ends exactly at its start", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>Parent</li><li>Selected</li><li>Next</li></ul>";
    const list = editor.querySelector("ul")!;
    const range = document.createRange();
    range.setStart(list.children[1].firstChild!, 0);
    range.setEnd(list.children[2].firstChild!, 0);

    changeListIndentAtRange(editor, range, "indent");
    expect(editor.innerHTML).toBe("<ul><li>Parent<ul><li>Selected</li></ul></li><li>Next</li></ul>");
  });

  it("keeps a following paragraph outside a row selection ending at its start", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>Parent</li><li>Last row</li></ul><div>Keep paragraph</div>";
    const list = editor.querySelector("ul")!;
    const paragraph = editor.querySelector("div")!;
    const range = document.createRange();
    range.setStart(list.children[1].firstChild!, 0);
    range.setEnd(paragraph.firstChild!, 0);

    changeListIndentAtRange(editor, range, "indent");
    expect(editor.innerHTML).toBe("<ul><li>Parent<ul><li>Last row</li></ul></li></ul><div>Keep paragraph</div>");
  });

  it("moves the caret with an item when the browser reports a list-child boundary", () => {
    const editor = document.createElement("div");
    editor.innerHTML = "<ul><li>Parent</li><li>Move</li></ul>";
    const list = editor.querySelector("ul")!;
    const range = collapsedRange(list, 2);
    const moved = changeListIndentAtRange(editor, range, "indent")!;

    expect(editor.innerHTML).toBe("<ul><li>Parent<ul><li>Move</li></ul></li></ul>");
    expect(moved.startContainer.textContent).toBe("Move");
  });
});
