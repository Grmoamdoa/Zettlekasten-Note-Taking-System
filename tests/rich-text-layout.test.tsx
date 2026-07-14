import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RichTextBlock } from "../app/rich-text-block";
import { contiguousHitTextSlices, expandHitIndexesToWholeWords } from "../app/text-layout";
import { renderDurableTextLinks } from "../app/workspace";

describe("rich text layout", () => {
  it("promotes one touched letter to its complete word and punctuation", () => {
    const text = "Alpha chosen, omega";
    const touchedLetter = text.indexOf("s");
    const expanded = expandHitIndexesToWholeWords(text, [touchedLetter]);

    expect(contiguousHitTextSlices(text, expanded)).toEqual([{ start: 6, end: 13 }]);
    expect(text.slice(6, 13)).toBe("chosen,");
  });

  it("reconstructs a blue tap target from a durable text-range connection", () => {
    const html = renderDurableTextLinks("<div>Alpha chosen text omega</div>", "block-a", [{
      id: "link-a",
      source: { kind: "text", id: "span-a", noteId: "note-a", pageId: "page-a" },
      target: { kind: "page", id: "page-b", noteId: "note-b", pageId: "page-b" },
      label: "Destination",
      context: "Lassoed text",
      createdAt: "2026-07-13T00:00:00.000Z",
      selection: { kind: "text-range", blockId: "block-a", start: 6, end: 17 },
    }]);

    expect(html).toContain('class="inline-deep-link"');
    expect(html).toContain('data-source-id="span-a"');
    expect(html).toContain(">chosen text</a>");
  });

  it("renders an externally created inline link while the editor still has focus", () => {
    const { rerender } = render(<RichTextBlock id="linked" html="<div>Chosen text stays visible</div>" label="Linked text" className="rich-editor" onChange={() => undefined} />);
    const editor = screen.getByRole("textbox", { name: "Linked text" });
    editor.focus();

    rerender(<RichTextBlock id="linked" html={'<div><a href="#" class="inline-deep-link" data-note-id="target" data-source-id="span-1" data-target-kind="note">Chosen text</a> stays visible</div>'} label="Linked text" className="rich-editor" onChange={() => undefined} />);

    expect(editor).toHaveFocus();
    expect(editor.querySelector("a.inline-deep-link")).toHaveTextContent("Chosen text");
    expect(editor).toHaveTextContent("Chosen text stays visible");
  });

  it("turns lassoed character hits into exact text slices instead of a whole text box", () => {
    const text = "First line Second line Third line";
    const start = text.indexOf("Second");
    const end = start + "Second line".length;
    const characterHits = [...Array(end - start).keys()].map((offset) => start + offset).filter((index) => text[index] !== " ");

    expect(contiguousHitTextSlices(text, characterHits)).toEqual([{ start, end }]);
    expect(text.slice(start, end)).toBe("Second line");
  });

  it("keeps visually separate lasso hits as separate linkable slices", () => {
    expect(contiguousHitTextSlices("alpha middle omega", [0, 1, 2, 3, 4, 13, 14, 15, 16, 17])).toEqual([
      { start: 0, end: 5 },
      { start: 13, end: 18 },
    ]);
  });

  it("keeps rectangular wrap exclusions out of saved authored HTML", () => {
    const onChange = vi.fn();
    render(<RichTextBlock id="wrapped" html="<div>Authored text</div>" label="Wrapped text" className="rich-editor" onChange={onChange} availableHeight={120} wrapExclusions={[{ side: "left", width: 70, top: 20, height: 50 }]} />);
    const editor = screen.getByRole("textbox", { name: "Wrapped text" });
    expect(editor.querySelector('[data-wrap-exclusion="left"]')).toBeInTheDocument();
    fireEvent.input(editor);
    expect(onChange).toHaveBeenLastCalledWith("<div>Authored text</div>");
    expect(onChange.mock.lastCall?.[0]).not.toContain("wrap-exclusion");
  });

  it("requests height expansion instead of silently clipping or adding a scrollbar", () => {
    const onHeightRequest = vi.fn();
    const { rerender } = render(<RichTextBlock id="fit" html="<div>Short</div>" label="Fit text" className="rich-editor" onChange={() => undefined} availableHeight={100} onHeightRequest={onHeightRequest} />);
    const editor = screen.getByRole("textbox", { name: "Fit text" });
    Object.defineProperty(editor, "clientHeight", { configurable: true, value: 100 });
    Object.defineProperty(editor, "scrollHeight", { configurable: true, value: 168 });
    rerender(<RichTextBlock id="fit" html="<div>Longer text that needs room</div>" label="Fit text" className="rich-editor" onChange={() => undefined} availableHeight={100} onHeightRequest={onHeightRequest} />);
    expect(onHeightRequest).toHaveBeenCalledWith(170);
    expect(editor).toHaveStyle({ overflow: "" });
  });

  it("returns a fitted editor to its natural top edge after paste growth", () => {
    const { rerender } = render(<RichTextBlock id="paste-fit" html="<div>Before</div>" label="Paste fit" className="rich-editor" onChange={() => undefined} availableHeight={100} onHeightRequest={() => undefined} />);
    const editor = screen.getByRole("textbox", { name: "Paste fit" });
    Object.defineProperty(editor, "clientHeight", { configurable: true, value: 180 });
    Object.defineProperty(editor, "scrollHeight", { configurable: true, value: 180 });
    editor.scrollTop = 92;
    editor.scrollLeft = 12;
    rerender(<RichTextBlock id="paste-fit" html="<div>After pasted content fits</div>" label="Paste fit" className="rich-editor" onChange={() => undefined} availableHeight={180} onHeightRequest={() => undefined} />);
    expect(editor.scrollTop).toBe(0);
    expect(editor.scrollLeft).toBe(0);
  });
});
