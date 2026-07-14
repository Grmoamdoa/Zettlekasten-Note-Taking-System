import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RichTextBlock } from "../app/rich-text-block";

describe("rich text layout", () => {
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
