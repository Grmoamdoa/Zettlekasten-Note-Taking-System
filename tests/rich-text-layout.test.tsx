import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { RichTextBlock, sanitizeRichText } from "../app/rich-text-block";
import { contiguousHitTextSlices, expandHitIndexesToWholeWords, lassoContainsTextCharacter } from "../app/text-layout";
import { renderDurableTextLinks } from "../app/workspace";

describe("rich text layout", () => {
  it("preserves ordered and unordered list markup in authored HTML", () => {
    const html = '<ul><li>First idea</li><li>Second idea</li></ul><ol><li>Next step</li></ol>';
    expect(sanitizeRichText(html)).toBe(html);
  });

  it("keeps empty bullet and numbered items editable with real caret placeholders", () => {
    const html = sanitizeRichText("<ul><li></li></ul><ol><li><span></span></li></ol>");
    expect(html).toBe("<ul><li><br></li></ul><ol><li><span></span><br></li></ol>");

    render(<RichTextBlock id="empty-list-lines" html={html} label="Empty list lines" className="rich-editor" onChange={() => undefined} />);
    const editor = screen.getByRole("textbox", { name: "Empty list lines" });
    expect(editor.querySelectorAll("li")).toHaveLength(2);
    expect(editor.querySelectorAll("li > br")).toHaveLength(2);
  });

  it("grows a wrapped text block to keep a trailing empty list row clickable", async () => {
    const onHeightRequest = vi.fn();
    const html = "<ul><li>First item</li><li><br></li></ul>";
    const { rerender } = render(<RichTextBlock id="wrapped-empty-list" html={html} label="Wrapped empty list" className="rich-editor" onChange={() => undefined} availableHeight={100} wrapExclusions={[{ side: "left", width: 40, top: 0, height: 40 }]} onHeightRequest={onHeightRequest} />);
    const editor = screen.getByRole("textbox", { name: "Wrapped empty list" });
    const emptyItem = editor.querySelectorAll("li")[1] as HTMLLIElement;
    Object.defineProperty(editor, "clientHeight", { configurable: true, value: 100 });
    Object.defineProperty(editor, "getBoundingClientRect", { configurable: true, value: () => ({ top: 0, bottom: 100, height: 100, width: 400, left: 0, right: 400 }) });
    Object.defineProperty(emptyItem, "getBoundingClientRect", { configurable: true, value: () => ({ top: 100, bottom: 150, height: 50, width: 300, left: 40, right: 340 }) });

    rerender(<RichTextBlock id="wrapped-empty-list" html={html} label="Wrapped empty list" className="rich-editor" onChange={() => undefined} availableHeight={100} wrapExclusions={[{ side: "left", width: 41, top: 0, height: 40 }]} onHeightRequest={onHeightRequest} />);

    await waitFor(() => expect(onHeightRequest).toHaveBeenCalledWith(152));
  });

  it("keeps the caret in the next list item after Enter publishes controlled HTML", async () => {
    const frameCallbacks: FrameRequestCallback[] = [];
    const requestFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frameCallbacks.push(callback);
      return frameCallbacks.length;
    });
    const ControlledList = () => {
      const [html, setHtml] = useState("<ul><li>First item</li></ul>");
      return <RichTextBlock id="list-enter" html={html} label="List entry" className="rich-editor" onChange={setHtml} />;
    };

    try {
      render(<ControlledList />);
      const editor = screen.getByRole("textbox", { name: "List entry" });
      const firstItemText = editor.querySelector("li")!.firstChild!;
      const range = document.createRange();
      range.setStart(firstItemText, firstItemText.textContent!.length);
      range.collapse(true);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);

      fireEvent.keyDown(editor, { key: "Enter" });
      await act(async () => { await Promise.resolve(); });
      act(() => frameCallbacks.forEach((callback) => callback(0)));

      const items = editor.querySelectorAll("li");
      expect(items).toHaveLength(2);
      expect(items[0]).toHaveTextContent("First item");
      expect(items[1].textContent).toBe("");
      expect(window.getSelection()?.anchorNode).toBe(items[1]);
      expect(window.getSelection()?.anchorOffset).toBe(0);
    } finally {
      requestFrame.mockRestore();
    }
  });

  it("uses Tab and Shift+Tab to nest and unnest the current list point", async () => {
    const frameCallbacks: FrameRequestCallback[] = [];
    const requestFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frameCallbacks.push(callback);
      return frameCallbacks.length;
    });
    const ControlledList = () => {
      const [html, setHtml] = useState("<ul><li>Parent point</li><li><br></li></ul>");
      return <RichTextBlock id="list-indent" html={html} label="Nested list" className="rich-editor" onChange={setHtml} />;
    };

    try {
      render(<ControlledList />);
      const editor = screen.getByRole("textbox", { name: "Nested list" });
      const emptyItem = editor.querySelectorAll("li")[1];
      const range = document.createRange();
      range.setStart(emptyItem, 0);
      range.collapse(true);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);

      fireEvent.keyDown(editor, { key: "Tab" });
      await act(async () => { await Promise.resolve(); });
      act(() => frameCallbacks.splice(0).forEach((callback) => callback(0)));
      expect(editor.innerHTML).toBe("<ul><li>Parent point<ul><li><br></li></ul></li></ul>");
      expect(window.getSelection()?.anchorNode).toBe(emptyItem);

      fireEvent.keyDown(editor, { key: "Tab", shiftKey: true });
      await act(async () => { await Promise.resolve(); });
      act(() => frameCallbacks.splice(0).forEach((callback) => callback(0)));
      expect(editor.innerHTML).toBe("<ul><li>Parent point</li><li><br></li></ul>");
      expect(window.getSelection()?.anchorNode).toBe(emptyItem);
    } finally {
      requestFrame.mockRestore();
    }
  });

  it("does not move an empty bullet caret backward when wrap floats are rebuilt", () => {
    const html = "<ul><li>First item</li><li><br></li></ul>";
    const view = render(<RichTextBlock id="wrapped-list-caret" html={html} label="Wrapped list caret" className="rich-editor" onChange={() => undefined} availableHeight={100} wrapExclusions={[{ side: "left", width: 40, top: 0, height: 40 }]} />);
    const editor = screen.getByRole("textbox", { name: "Wrapped list caret" });
    const emptyItem = editor.querySelectorAll("li")[1];
    const range = document.createRange();
    range.setStart(emptyItem, 0);
    range.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);

    view.rerender(<RichTextBlock id="wrapped-list-caret" html={html} label="Wrapped list caret" className="rich-editor" onChange={() => undefined} availableHeight={120} wrapExclusions={[{ side: "left", width: 40, top: 0, height: 40 }]} />);

    expect(window.getSelection()?.anchorNode).toBe(emptyItem);
    expect(window.getSelection()?.anchorOffset).toBe(0);
  });

  it("promotes one touched letter to its complete word and punctuation", () => {
    const text = "Alpha chosen, omega";
    const touchedLetter = text.indexOf("s");
    const expanded = expandHitIndexesToWholeWords(text, [touchedLetter]);

    expect(contiguousHitTextSlices(text, expanded)).toEqual([{ start: 6, end: 13 }]);
    expect(text.slice(6, 13)).toBe("chosen,");
  });

  it("does not merge separate rendered lines into one word when textContent has no separators", () => {
    const text = "XaliaRoskilTiberius Lament";
    const expanded = expandHitIndexesToWholeWords(text, [text.indexOf("X")], ["Xalia".length, "XaliaRoskil".length]);

    expect(expanded).toEqual([0, 1, 2, 3, 4]);
    expect(text.slice(expanded[0], expanded.at(-1)! + 1)).toBe("Xalia");
  });

  it("does not select a neighboring line whose line box is only grazed by the lasso", () => {
    const xaliaLasso = [{ x: 0, y: 0 }, { x: 70, y: 0 }, { x: 70, y: 20 }, { x: 0, y: 20 }];

    expect(lassoContainsTextCharacter({ left: 8, top: 4, right: 48, bottom: 16 }, xaliaLasso)).toBe(true);
    expect(lassoContainsTextCharacter({ left: 8, top: 19, right: 48, bottom: 39 }, xaliaLasso)).toBe(false);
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

  it("reconstructs a multi-line text range as valid per-line blue anchors", () => {
    const html = renderDurableTextLinks("<div>Xalia</div><div>Roskil</div><div>Tiberius Lament</div>", "block-a", [{
      id: "link-a",
      source: { kind: "text", id: "span-a", noteId: "note-a", pageId: "page-a" },
      target: { kind: "page", id: "page-b", noteId: "note-b", pageId: "page-b" },
      label: "Destination",
      context: "Lassoed text",
      createdAt: "2026-07-13T00:00:00.000Z",
      selection: { kind: "text-range", blockId: "block-a", start: 0, end: 19 },
    }]);
    const container = document.createElement("div");
    container.innerHTML = html;
    const anchors = [...container.querySelectorAll("a.inline-deep-link")];

    expect(anchors).toHaveLength(3);
    expect(anchors.map((anchor) => anchor.textContent)).toEqual(["Xalia", "Roskil", "Tiberius"]);
    expect(anchors.every((anchor) => anchor.getAttribute("data-source-id") === "span-a")).toBe(true);
    expect(container.querySelector("a div")).toBeNull();
    expect(container.textContent).toBe("XaliaRoskilTiberius Lament");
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

  it("keeps a linked word editable at the character caret while the text box is in edit mode", () => {
    const onChange = vi.fn();
    const onLinkActivate = vi.fn();
    render(<RichTextBlock
      id="linked-editing"
      html={'<div><a href="#" class="inline-deep-link" data-note-id="target" data-source-id="span-1" data-target-kind="note">Chosen text</a> stays visible</div>'}
      label="Editable linked text"
      className="rich-editor"
      onChange={onChange}
      onLinkActivate={onLinkActivate}
    />);
    const editor = screen.getByRole("textbox", { name: "Editable linked text" });
    const link = editor.querySelector<HTMLAnchorElement>("a.inline-deep-link")!;
    const linkedText = link.firstChild!;
    editor.focus();

    const range = document.createRange();
    range.setStart(linkedText, 4);
    range.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    fireEvent.pointerDown(link, { pointerId: 7, clientX: 40, clientY: 12 });
    fireEvent.pointerUp(link, { pointerId: 7, clientX: 40, clientY: 12 });
    fireEvent.click(link);

    expect(onLinkActivate).not.toHaveBeenCalled();
    expect(window.getSelection()?.anchorNode).toBe(linkedText);
    expect(window.getSelection()?.anchorOffset).toBe(4);

    linkedText.textContent = "ChosXn text";
    fireEvent.input(editor);
    expect(onChange).toHaveBeenLastCalledWith(expect.stringContaining(">ChosXn text</a>"));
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

  it("keeps authored blocks and the text selection stable when wrap geometry is rebuilt", () => {
    const { rerender } = render(<RichTextBlock id="stable-wrap" html="<div>Alpha</div><div>Beta</div>" label="Stable wrapped text" className="rich-editor" onChange={() => undefined} availableHeight={140} wrapExclusions={[{ side: "left", width: 40, top: 8, height: 60 }]} />);
    const editor = screen.getByRole("textbox", { name: "Stable wrapped text" });
    const alpha = editor.querySelector("div")!.firstChild!;
    const range = document.createRange();
    range.setStart(alpha, 1);
    range.setEnd(alpha, 5);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);

    rerender(<RichTextBlock id="stable-wrap" html="<DIV>Alpha</DIV><DIV>Beta</DIV>" label="Stable wrapped text" className="rich-editor" onChange={() => undefined} availableHeight={140} wrapExclusions={[{ side: "left", width: 52, top: 8, height: 72 }]} />);

    expect(editor.querySelectorAll("div")).toHaveLength(2);
    expect(editor).toHaveTextContent("AlphaBeta");
    expect(window.getSelection()?.toString()).toBe("lpha");
    expect(editor).toHaveClass("has-wrap-exclusions");
  });

  it("requests height expansion instead of silently clipping or adding a scrollbar", async () => {
    const onHeightRequest = vi.fn();
    const { rerender } = render(<RichTextBlock id="fit" html="<div>Short</div>" label="Fit text" className="rich-editor" onChange={() => undefined} availableHeight={100} onHeightRequest={onHeightRequest} />);
    const editor = screen.getByRole("textbox", { name: "Fit text" });
    Object.defineProperty(editor, "clientHeight", { configurable: true, value: 100 });
    Object.defineProperty(editor, "scrollHeight", { configurable: true, value: 168 });
    rerender(<RichTextBlock id="fit" html="<div>Longer text that needs room</div>" label="Fit text" className="rich-editor" onChange={() => undefined} availableHeight={100} onHeightRequest={onHeightRequest} />);
    await waitFor(() => expect(onHeightRequest).toHaveBeenCalledWith(170));
    expect(editor).toHaveStyle({ overflow: "" });
  });

  it("remeasures unchanged text when inherited line spacing changes", async () => {
    const onHeightRequest = vi.fn();
    const html = "<div>Ideas:</div><ul><li>A long wrapped idea</li><li><br></li></ul>";
    const view = render(<RichTextBlock id="spacing" html={html} label="Spacing text" onChange={() => undefined} availableHeight={100} layoutKey="1.6" onHeightRequest={onHeightRequest} />);
    const editor = screen.getByRole("textbox", { name: "Spacing text" });
    Object.defineProperty(editor, "clientHeight", { configurable: true, value: 100 });
    Object.defineProperty(editor, "scrollHeight", { configurable: true, value: 190 });
    view.rerender(<RichTextBlock id="spacing" html={html} label="Spacing text" onChange={() => undefined} availableHeight={100} layoutKey="2" onHeightRequest={onHeightRequest} />);
    await waitFor(() => expect(onHeightRequest).toHaveBeenCalledWith(192));
    expect(editor.querySelectorAll("li")).toHaveLength(2);
    expect(editor.textContent).toBe("Ideas:A long wrapped idea");
  });

  it("keeps a generated wrap float from manufacturing overflow during linked-note navigation", () => {
    const onHeightRequest = vi.fn();
    const exclusions = [{ side: "left" as const, width: 70, top: 20, height: 50 }];
    const { rerender } = render(<RichTextBlock id="wrapped-fit" html="<div>Wrapped text</div>" label="Wrapped fit" className="rich-editor" onChange={() => undefined} availableHeight={100} wrapExclusions={exclusions} onHeightRequest={onHeightRequest} />);
    const editor = screen.getByRole("textbox", { name: "Wrapped fit" });
    editor.style.paddingTop = "8px";
    editor.style.paddingBottom = "8px";
    Object.defineProperty(editor, "clientHeight", { configurable: true, value: 100 });
    Object.defineProperty(editor, "scrollHeight", {
      configurable: true,
      get: () => Number.parseFloat(editor.querySelector<HTMLElement>("[data-wrap-exclusion]")?.style.height ?? "0") + 16,
    });

    rerender(<RichTextBlock id="wrapped-fit" html="<div>Wrapped text changed</div>" label="Wrapped fit" className="rich-editor" onChange={() => undefined} availableHeight={100} wrapExclusions={exclusions} onHeightRequest={onHeightRequest} />);

    expect(editor.querySelector<HTMLElement>("[data-wrap-exclusion]")).toHaveStyle({ height: "70px" });
    expect(onHeightRequest).not.toHaveBeenCalled();
  });

  it("does not grow a Phandalin-style linked block from a huge layout-only float", () => {
    const onHeightRequest = vi.fn();
    const exclusions = [{ side: "left" as const, width: 138, top: 52, height: 7304 }];
    const { rerender } = render(<RichTextBlock id="phandalin-body" html={'<div><a href="#" class="inline-deep-link" data-note-id="phandalin" data-page-id="phandalin-page">Phandalin.</a> The road continues beyond the town.</div>'} label="Phandalin body" className="rich-editor" onChange={() => undefined} availableHeight={200} wrapExclusions={exclusions} onHeightRequest={onHeightRequest} />);
    const editor = screen.getByRole("textbox", { name: "Phandalin body" });
    Object.defineProperty(editor, "clientHeight", { configurable: true, value: 200 });
    Object.defineProperty(editor, "scrollHeight", {
      configurable: true,
      get: () => Number.parseFloat(editor.querySelector<HTMLElement>("[data-wrap-exclusion]")?.style.height ?? "0") + 4,
    });

    for (const html of [
      '<div><a href="#" class="inline-deep-link" data-note-id="phandalin" data-page-id="phandalin-page">Phandalin.</a> The road continues beyond the town.</div>',
      '<div><a href="#" class="inline-deep-link" data-note-id="phandalin" data-page-id="phandalin-page">Phandalin.</a> The road continues beyond the town and toward the mines.</div>',
      '<div><a href="#" class="inline-deep-link" data-note-id="phandalin" data-page-id="phandalin-page">Phandalin.</a> The road continues beyond the town and toward the mines at dusk.</div>',
    ]) {
      rerender(<RichTextBlock id="phandalin-body" html={html} label="Phandalin body" className="rich-editor" onChange={() => undefined} availableHeight={200} wrapExclusions={exclusions} onHeightRequest={onHeightRequest} />);
    }

    expect(editor.querySelector<HTMLElement>("[data-wrap-exclusion]")).toHaveStyle({ height: "7356px" });
    expect(onHeightRequest).not.toHaveBeenCalled();
  });

  it("grows from authored rendered content beyond a float and coalesces repeated measurements", () => {
    const onHeightRequest = vi.fn();
    const frameCallbacks: FrameRequestCallback[] = [];
    const requestFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frameCallbacks.push(callback);
      return frameCallbacks.length;
    });
    const cancelFrame = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
    const originalRangeRects = Range.prototype.getClientRects;
    Object.defineProperty(Range.prototype, "getClientRects", {
      configurable: true,
      value: function () {
        return this.toString().includes("visible overflow") ? [{ top: 0, bottom: 240, left: 0, right: 100, width: 100, height: 20 }] : [];
      },
    });

    try {
      const { rerender } = render(<RichTextBlock id="authored-overflow" html="<div>Before</div>" label="Authored overflow" className="rich-editor" onChange={() => undefined} availableHeight={200} wrapExclusions={[{ side: "left", width: 80, top: 30, height: 7300 }]} onHeightRequest={onHeightRequest} />);
      const editor = screen.getByRole("textbox", { name: "Authored overflow" });
      Object.defineProperty(editor, "clientHeight", { configurable: true, value: 200 });
      Object.defineProperty(editor, "getBoundingClientRect", { configurable: true, value: () => ({ top: 0, bottom: 200, height: 200, width: 400, left: 0, right: 400 }) });

      for (const html of ["<div>visible overflow one</div>", "<div>visible overflow two</div>", "<div>visible overflow three</div>"]) {
        rerender(<RichTextBlock id="authored-overflow" html={html} label="Authored overflow" className="rich-editor" onChange={() => undefined} availableHeight={200} wrapExclusions={[{ side: "left", width: 80, top: 30, height: 7300 }]} onHeightRequest={onHeightRequest} />);
      }

      expect(requestFrame).toHaveBeenCalledTimes(1);
      expect(onHeightRequest).not.toHaveBeenCalled();
      act(() => frameCallbacks[0](0));
      expect(onHeightRequest).toHaveBeenCalledTimes(1);
      expect(onHeightRequest).toHaveBeenCalledWith(242);
    } finally {
      requestFrame.mockRestore();
      cancelFrame.mockRestore();
      Object.defineProperty(Range.prototype, "getClientRects", { configurable: true, value: originalRangeRects });
    }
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

  it("keeps clip fields fixed, exposes overflow, and computes a deterministic shrink scale", () => {
    const request = vi.fn();
    const { rerender } = render(<RichTextBlock id="overflow" html="<div>Long text</div>" label="Overflow field" className="rich-editor" onChange={() => undefined} availableHeight={40} overflow="clip" onHeightRequest={request} />);
    const editor = screen.getByRole("textbox", { name: "Overflow field" });
    Object.defineProperty(editor, "clientHeight", { configurable: true, value: 40 });
    Object.defineProperty(editor, "scrollHeight", { configurable: true, value: 160 });
    rerender(<RichTextBlock id="overflow" html="<div>Long changed text</div>" label="Overflow field" className="rich-editor" onChange={() => undefined} availableHeight={40} overflow="clip" onHeightRequest={request} />);
    expect(request).not.toHaveBeenCalled();
    expect(editor).toHaveAttribute("data-overflow", "clip");
    expect(editor).toHaveAttribute("data-fit-overflow", "true");
    expect(editor).toHaveAttribute("aria-description", "This fixed writing field contains more text than its detected rows can show.");
    rerender(<RichTextBlock id="overflow" html="<div>Long changed text again</div>" label="Overflow field" className="rich-editor" onChange={() => undefined} availableHeight={40} overflow="shrink" onHeightRequest={request} />);
    expect(request).not.toHaveBeenCalled();
    expect(Number(editor.style.getPropertyValue("--field-fit-scale"))).toBeGreaterThanOrEqual(.5);
    expect(Number(editor.style.getPropertyValue("--field-fit-scale"))).toBeLessThan(1);
  });

  it("keeps fixed single-line fields on one line and fits both dimensions", () => {
    const { rerender } = render(<RichTextBlock id="single-fit" html="<div>Planning, quality, progress</div>" label="Single fit" className="rich-editor" onChange={() => undefined} availableHeight={24} overflow="shrink" multiline={false} />);
    const editor = screen.getByRole("textbox", { name: "Single fit" });
    Object.defineProperties(editor, {
      clientHeight: { configurable: true, value: 24 },
      scrollHeight: { configurable: true, value: 30 },
      clientWidth: { configurable: true, value: 120 },
      scrollWidth: { configurable: true, value: 240 },
    });
    rerender(<RichTextBlock id="single-fit" html="<div>Planning, quality, progress.</div>" label="Single fit" className="rich-editor" onChange={() => undefined} availableHeight={24} overflow="shrink" multiline={false} />);
    expect(editor).toHaveAttribute("aria-multiline", "false");
    expect(editor).toHaveAttribute("data-multiline", "false");
    expect(editor).toHaveStyle({ whiteSpace: "nowrap", overflowWrap: "normal", wordBreak: "normal" });
    expect(editor.style.getPropertyValue("--field-fit-scale")).toBe("0.5");
    expect(editor.style.getPropertyValue("--field-fit-padding-top")).not.toBe("");
  });

  it("remeasures repeated shrink passes from the unscaled authored layout", () => {
    const { rerender } = render(<RichTextBlock id="repeat-shrink" html="<div>Before</div>" label="Repeated shrink" className="rich-editor" onChange={() => undefined} availableHeight={100} overflow="shrink" />);
    const editor = screen.getByRole("textbox", { name: "Repeated shrink" });
    Object.defineProperty(editor, "clientHeight", { configurable: true, value: 100 });
    Object.defineProperty(editor, "scrollHeight", { configurable: true, get: () => editor.style.getPropertyValue("--field-fit-scale") ? 100 : 200 });
    rerender(<RichTextBlock id="repeat-shrink" html="<div>First pass</div>" label="Repeated shrink" className="rich-editor" onChange={() => undefined} availableHeight={100} overflow="shrink" />);
    expect(editor.style.getPropertyValue("--field-fit-scale")).toBe("0.5");
    rerender(<RichTextBlock id="repeat-shrink" html="<div>Second pass</div>" label="Repeated shrink" className="rich-editor" onChange={() => undefined} availableHeight={100} overflow="shrink" />);
    expect(editor.style.getPropertyValue("--field-fit-scale")).toBe("0.5");
  });

  it("allows unbroken URLs and long tokens to wrap inside their text box", () => {
    const unbrokenUrl = "https://example.test/a-very-long-path-without-any-natural-breaks-or-whitespace-1234567890";
    render(<RichTextBlock id="long-token" html={`<div>${unbrokenUrl}</div>`} label="Long token" className="rich-editor" onChange={() => undefined} availableHeight={100} />);
    const editor = screen.getByRole("textbox", { name: "Long token" });

    expect(editor).toHaveTextContent(unbrokenUrl);
    expect(editor).toHaveStyle({ overflowWrap: "anywhere", wordBreak: "break-word" });
  });
});
