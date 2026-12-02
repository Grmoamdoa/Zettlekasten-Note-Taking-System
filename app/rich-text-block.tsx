"use client";

import DOMPurify from "dompurify";
import { ClipboardEvent, FocusEvent, KeyboardEvent, MouseEvent, PointerEvent, useEffect, useLayoutEffect, useRef } from "react";
import { TextWrapExclusion } from "./text-layout";
import { changeListIndentAtRange, enterInListAtRange } from "./rich-text-format";

export type InlineLinkTarget = {
  noteId: string;
  pageId?: string;
  pdfPage?: number;
  objectId?: string;
  sourceId?: string;
  targetKind?: "workspace" | "folder" | "file" | "note" | "page" | "text" | "shape" | "stroke" | "image" | "pdf" | "region" | "web";
};

type RichTextBlockProps = {
  id: string;
  html: string;
  label: string;
  className?: string;
  onChange: (html: string) => void;
  onFocus?: (element: HTMLDivElement) => void;
  onBlur?: (event: FocusEvent<HTMLDivElement>) => void;
  onLinkActivate?: (target: InlineLinkTarget) => void;
  onLinkPressStart?: (target: InlineLinkTarget, position: { x: number; y: number }) => void;
  onLinkPressEnd?: () => void;
  onLinkPreview?: (target: InlineLinkTarget) => void;
  wrapExclusions?: TextWrapExclusion[];
  availableHeight?: number;
  /** Inherited typography can reflow content without resizing the editor. */
  layoutKey?: string;
  onHeightRequest?: (height: number) => void;
  overflow?: "grow" | "clip" | "shrink";
  placeholder?: string;
  multiline?: boolean;
  /** Restore a model-safe text selection after an app-level history change. */
  selectionRestore?: { start: number; end: number; version: number; focus?: boolean };
  onSelectionRestored?: () => void;
};

const SANITIZE_OPTIONS = {
  ALLOWED_TAGS: ["p", "div", "br", "strong", "b", "em", "i", "u", "mark", "span", "a", "ul", "ol", "li"],
  ALLOWED_ATTR: ["href", "data-note-id", "data-page-id", "data-pdf-page", "data-object-id", "data-source-id", "data-target-kind", "class", "style"],
};

const ensureEditableListPlaceholders = (root: HTMLDivElement) => {
  root.querySelectorAll<HTMLLIElement>("ul > li, ol > li").forEach((item) => {
    const hasText = !!item.textContent?.replaceAll("\u200B", "").trim();
    const hasEditableContent = !!item.querySelector("br, img, video, audio, iframe");
    if (!hasText && !hasEditableContent) item.appendChild(document.createElement("br"));
  });
};

export const sanitizeRichText = (html: string) => {
  let safe: string;
  if (typeof window !== "undefined" && typeof DOMPurify.sanitize === "function") {
    safe = DOMPurify.sanitize(html, SANITIZE_OPTIONS);
  } else {
    safe = html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/\son\w+\s*=\s*(["']).*?\1/gi, "")
      .replace(/javascript:/gi, "");
  }
  if (typeof document === "undefined") return safe;
  const container = document.createElement("div");
  container.innerHTML = safe;
  ensureEditableListPlaceholders(container);
  return container.innerHTML;
};

/** Compare authored markup in the browser's stable parsed form. */
const canonicalRichText = (html: string) => {
  const safe = sanitizeRichText(html);
  if (typeof document === "undefined") return safe;
  const container = document.createElement("div");
  container.innerHTML = safe;
  return container.innerHTML;
};

export function plainTextToRichText(text: string) {
  const escaped = text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return escaped.split("\n").map((line) => `<div>${line || "<br>"}</div>`).join("");
}

const boundaryAtTextOffset = (editor: HTMLElement, requestedOffset: number) => {
  const offset = Math.max(0, requestedOffset);
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let remaining = offset;
  let lastText: Text | null = null;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (node.parentElement?.closest("[data-wrap-exclusion]")) continue;
    lastText = node;
    if (remaining <= node.data.length) return { node, offset: remaining };
    remaining -= node.data.length;
  }
  return lastText ? { node: lastText, offset: lastText.data.length } : null;
};

const restoreSelection = (editor: HTMLDivElement, restore: NonNullable<RichTextBlockProps["selectionRestore"]>) => {
  const start = boundaryAtTextOffset(editor, restore.start);
  const end = boundaryAtTextOffset(editor, restore.end);
  if (!start || !end) return;
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  if (restore.focus && document.activeElement !== editor) editor.focus({ preventScroll: true });
};

/**
 * Temporary wrap floats are inserted before authored content. A DOM Range that
 * starts at the editor itself uses child indexes, so restoring that Range after
 * a float rebuild can move a caret or split the next edit at the wrong place.
 * Store offsets in authored text instead and rebuild the Range afterwards.
 */
const selectionOffsets = (editor: HTMLDivElement, range: Range) => {
  if (!editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return null;
  const offsetAt = (container: Node, offset: number) => {
    const prefix = document.createRange();
    prefix.selectNodeContents(editor);
    prefix.setEnd(container, offset);
    return prefix.toString().length;
  };
  return { start: offsetAt(range.startContainer, range.startOffset), end: offsetAt(range.endContainer, range.endOffset) };
};

const restoreSelectionOffsets = (editor: HTMLDivElement, offsets: { start: number; end: number } | null) => {
  if (!offsets) return;
  const start = boundaryAtTextOffset(editor, offsets.start);
  const end = boundaryAtTextOffset(editor, offsets.end);
  if (!start || !end) return;
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

type WrapSegment = { top: number; bottom: number; width: number };

/**
 * A single float can describe several vertical obstacle slices without making
 * later floats stack beside it. The zero-width spine connects the slices, and
 * shape-outside exposes only their canonical page-space footprints to text.
 */
const wrapShape = (side: "left" | "right", exclusions: TextWrapExclusion[], totalHeight: number) => {
  const points = new Set<number>([0, totalHeight]);
  exclusions.forEach((item) => {
    points.add(Math.max(0, Math.min(totalHeight, item.top)));
    points.add(Math.max(0, Math.min(totalHeight, item.top + item.height)));
  });
  const edges = [...points].sort((left, right) => left - right);
  const slices: WrapSegment[] = [];
  for (let index = 1; index < edges.length; index += 1) {
    const top = edges[index - 1];
    const bottom = edges[index];
    if (bottom <= top) continue;
    const width = Math.max(0, ...exclusions
      .filter((item) => item.top < bottom && item.top + item.height > top)
      .map((item) => item.width));
    if (!width) continue;
    const previous = slices.at(-1);
    if (previous && previous.bottom === top && previous.width === width) previous.bottom = bottom;
    else slices.push({ top, bottom, width });
  }
  const maxWidth = Math.max(0, ...slices.map((item) => item.width));
  if (!maxWidth) return null;
  const spine = side === "left" ? 0 : maxWidth;
  const path = [`${spine}px 0px`];
  slices.forEach((item) => {
    const edge = side === "left" ? item.width : maxWidth - item.width;
    path.push(`${spine}px ${item.top}px`, `${edge}px ${item.top}px`, `${edge}px ${item.bottom}px`, `${spine}px ${item.bottom}px`);
  });
  path.push(`${spine}px ${totalHeight}px`);
  return { width: maxWidth, shape: `polygon(${path.join(", ")})` };
};

/**
 * Measure authored rendered content after the floats have shaped its lines.
 * Generated exclusions are deliberately ignored: their own box geometry is
 * not content that should make a grow field taller.
 */
const authoredRenderedBottom = (editor: HTMLDivElement) => {
  const floats = [...editor.querySelectorAll<HTMLElement>("[data-wrap-exclusion]")];
  if (!floats.length) return editor.scrollHeight;
  const editorRect = editor.getBoundingClientRect();
  const scaleY = editor.clientHeight > 0 && editorRect.height > 0 ? editorRect.height / editor.clientHeight : 1;
  let bottom = 0;
  const recordRect = (rect: DOMRect | ClientRect) => {
    if (rect.height <= 0 || rect.width <= 0) return;
    bottom = Math.max(bottom, (rect.bottom - editorRect.top) / scaleY);
  };
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (node.parentElement?.closest("[data-wrap-exclusion]")) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = typeof range.getClientRects === "function" ? range.getClientRects() : [];
    for (const rect of Array.from(rects)) recordRect(rect);
  }
  // Text ranges do not expose geometry for blank list rows. Include authored
  // block boxes on every pass so trailing empty bullets/numbers still grow the
  // field beyond wrap exclusions and remain inside its clickable bounds.
  editor.querySelectorAll<HTMLElement>("div, p, ul, ol, li, br").forEach((node) => {
    if (!node.closest("[data-wrap-exclusion]")) recordRect(node.getBoundingClientRect());
  });
  return bottom > 0 ? Math.max(editor.clientHeight, Math.ceil(bottom)) : editor.clientHeight;
};

/** Actual glyph/empty-row extent for fixed clip fields; scrollHeight includes
 * the unused tail of the final large line box and would report false overflow
 * on text that is fully visible above the last printed rule. */
const authoredVisibleBottom = (editor: HTMLDivElement) => {
  const editorRect = editor.getBoundingClientRect();
  const scaleY = editor.clientHeight > 0 && editorRect.height > 0 ? editorRect.height / editor.clientHeight : 1;
  let bottom = 0;
  const record = (rect: DOMRect | ClientRect) => {
    if (rect.height <= 0 || rect.width <= 0) return;
    bottom = Math.max(bottom, (rect.bottom - editorRect.top) / scaleY);
  };
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (node.parentElement?.closest("[data-wrap-exclusion]")) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = typeof range.getClientRects === "function" ? range.getClientRects() : [];
    for (const rect of Array.from(rects)) record(rect);
  }
  editor.querySelectorAll<HTMLElement>("div:empty, p:empty, li:empty, br").forEach((node) => record(node.getBoundingClientRect()));
  return bottom > 0 ? Math.ceil(bottom) : editor.scrollHeight;
};

export function RichTextBlock({ id, html, label, className, onChange, onFocus, onBlur, onLinkActivate, onLinkPressStart, onLinkPressEnd, onLinkPreview, wrapExclusions = [], availableHeight, layoutKey, onHeightRequest, overflow = "grow", placeholder, multiline = true, selectionRestore, onSelectionRestored }: RichTextBlockProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const pointerLinkEditsTextRef = useRef<boolean | null>(null);
  const heightRequestRef = useRef(onHeightRequest);
  const pendingHeightRequestRef = useRef<number | null>(null);
  const heightRequestFrameRef = useRef<number | null>(null);
  const restoredSelectionVersionRef = useRef<number | null>(null);
  useLayoutEffect(() => { heightRequestRef.current = onHeightRequest; }, [onHeightRequest]);

  const clearScheduledHeightRequest = () => {
    if (heightRequestFrameRef.current !== null) window.cancelAnimationFrame(heightRequestFrameRef.current);
    heightRequestFrameRef.current = null;
    pendingHeightRequestRef.current = null;
  };

  const scheduleHeightRequest = (height: number) => {
    if (pendingHeightRequestRef.current !== null && pendingHeightRequestRef.current >= height) return;
    pendingHeightRequestRef.current = height;
    if (heightRequestFrameRef.current !== null) return;
    heightRequestFrameRef.current = window.requestAnimationFrame(() => {
      heightRequestFrameRef.current = null;
      const requestedHeight = pendingHeightRequestRef.current;
      pendingHeightRequestRef.current = null;
      if (requestedHeight !== null) heightRequestRef.current?.(requestedHeight);
    });
  };

  useEffect(() => () => {
    if (heightRequestFrameRef.current !== null) window.cancelAnimationFrame(heightRequestFrameRef.current);
    heightRequestFrameRef.current = null;
    pendingHeightRequestRef.current = null;
  }, []);

  const installWrapExclusions = (editor: HTMLDivElement) => {
    // A float lives in the editor's content box. Giving it the outer block's
    // full height makes the float plus editor padding overflow forever, so a
    // grow field requests another height on every layout commit.
    const style = window.getComputedStyle(editor);
    const verticalPadding = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
    const renderedHeight = editor.clientHeight > 0 ? editor.clientHeight : (availableHeight ?? 1);
    const totalHeight = Math.max(1, renderedHeight - verticalPadding);
    const signature = JSON.stringify({ wrapExclusions, totalHeight });
    if (editor.dataset.wrapSignature === signature) return;
    const selection = window.getSelection();
    const selectedRange = selection?.rangeCount && editor.contains(selection.anchorNode)
      ? selection.getRangeAt(0)
      : null;
    // Descendant ranges stay attached to their authored nodes while the
    // generated floats are rebuilt. Converting an empty list-item caret to a
    // text offset is lossy (it shares the previous row's offset) and can jump
    // the caret back a bullet. Only root-boundary ranges need reconstruction.
    const savedOffsets = selectedRange && (selectedRange.startContainer === editor || selectedRange.endContainer === editor)
      ? selectionOffsets(editor, selectedRange)
      : null;
    editor.querySelectorAll("[data-wrap-exclusion]").forEach((node) => node.remove());
    // Every obstacle stays in canonical editor/page coordinates. Filtering from
    // an earlier line layout is unsafe: a preceding wrap can push later text
    // into an obstacle that did not initially overlap a measured glyph.
    (["left", "right"] as const).forEach((side) => {
      const items = wrapExclusions.filter((item) => item.side === side && item.width > 0 && item.height > 0)
        .map((item) => ({ ...item, top: Math.max(0, item.top), height: Math.max(0, item.height) }))
        .filter((item) => item.height > 0);
      const floatHeight = Math.max(1, ...items.map((item) => item.top + item.height));
      const shape = wrapShape(side, items, floatHeight);
      if (!shape) return;
      const exclusion = document.createElement("span");
      exclusion.dataset.wrapExclusion = side;
      exclusion.contentEditable = "false";
      exclusion.setAttribute("aria-hidden", "true");
      exclusion.style.cssText = `display:block;float:${side};width:${shape.width}px;height:${floatHeight}px;shape-outside:${shape.shape};pointer-events:none;`;
      editor.insertBefore(exclusion, editor.firstChild);
    });
    editor.classList.toggle("has-wrap-exclusions", !!editor.querySelector("[data-wrap-exclusion]"));
    editor.dataset.wrapSignature = signature;
    restoreSelectionOffsets(editor, savedOffsets);
  };

  const measureOverflow = (editor: HTMLDivElement, force = false) => {
    if (!availableHeight || editor.clientHeight <= 0) return;
    if (overflow !== "grow") clearScheduledHeightRequest();
    const clearFitStyles = () => {
      editor.style.removeProperty("--field-fit-scale");
      editor.style.removeProperty("--field-fit-padding-top");
      editor.style.removeProperty("--field-fit-padding-right");
      editor.style.removeProperty("--field-fit-padding-bottom");
      editor.style.removeProperty("--field-fit-padding-left");
    };
    if (overflow === "shrink") {
      const boxSignature = `${editor.clientWidth}x${editor.clientHeight}`;
      if (!force && editor.dataset.fitBox === boxSignature && editor.style.getPropertyValue("--field-fit-scale")) return;
      // Measure the unscaled browser result, then uniformly fit both text and
      // editor padding inside the real nested box. Single-line fields include
      // their horizontal extent; fixed geometry is never enlarged.
      clearFitStyles();
      const style = window.getComputedStyle(editor);
      const baseSize = Number.parseFloat(style.fontSize) || 16;
      const padding = {
        top: Number.parseFloat(style.paddingTop) || 0,
        right: Number.parseFloat(style.paddingRight) || 0,
        bottom: Number.parseFloat(style.paddingBottom) || 0,
        left: Number.parseFloat(style.paddingLeft) || 0,
      };
      const requiredHeight = Math.max(1, authoredRenderedBottom(editor));
      const requiredWidth = Math.max(1, editor.scrollWidth);
      const widthScale = !multiline && editor.clientWidth > 0 ? editor.clientWidth / requiredWidth : 1;
      const requestedScale = Math.min(1, editor.clientHeight / requiredHeight, widthScale);
      const minimumScale = Math.min(1, 8 / baseSize);
      const scale = Math.max(minimumScale, requestedScale);
      const roundedScale = Math.round(scale * 1000) / 1000;
      editor.style.setProperty("--field-fit-scale", String(roundedScale));
      editor.style.setProperty("--field-fit-padding-top", `${Math.round(padding.top * roundedScale * 100) / 100}px`);
      editor.style.setProperty("--field-fit-padding-right", `${Math.round(padding.right * roundedScale * 100) / 100}px`);
      editor.style.setProperty("--field-fit-padding-bottom", `${Math.round(padding.bottom * roundedScale * 100) / 100}px`);
      editor.style.setProperty("--field-fit-padding-left", `${Math.round(padding.left * roundedScale * 100) / 100}px`);
      const cannotFitReadably = requestedScale + .001 < minimumScale;
      editor.dataset.fitOverflow = cannotFitReadably ? "true" : "false";
      editor.dataset.fitBox = boxSignature;
      if (cannotFitReadably) editor.setAttribute("aria-description", "This fixed writing field contains more text than can fit at the minimum readable size.");
      else editor.removeAttribute("aria-description");
      editor.scrollTop = 0;
      editor.scrollLeft = 0;
      return;
    }
    const measuredBottom = overflow === "clip" ? authoredVisibleBottom(editor) : authoredRenderedBottom(editor);
    clearFitStyles();
    delete editor.dataset.fitBox;
    const clipped = overflow === "clip" && (measuredBottom > editor.clientHeight + 1 || editor.scrollWidth > editor.clientWidth + 1);
    editor.dataset.fitOverflow = clipped ? "true" : "false";
    if (clipped) editor.setAttribute("aria-description", "This fixed writing field contains more text than its detected rows can show.");
    else editor.removeAttribute("aria-description");
    if (measuredBottom <= editor.clientHeight + 1) {
      clearScheduledHeightRequest();
      // Safari scrolls contenteditable elements to the paste caret even after their
      // container grows. Once all content fits, return to the natural top edge so
      // the beginning of the pasted text is not left looking clipped.
      editor.scrollTop = 0;
      editor.scrollLeft = 0;
      return;
    }
    if (overflow === "clip") {
      editor.scrollTop = 0;
      editor.scrollLeft = 0;
      return;
    }
    if (overflow === "grow") scheduleHeightRequest(Math.ceil(availableHeight + measuredBottom - editor.clientHeight + 2));
  };

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const safeHtml = canonicalRichText(html);
    const authored = editor.cloneNode(true) as HTMLDivElement;
    authored.querySelectorAll("[data-wrap-exclusion]").forEach((node) => node.remove());
    // Typing publishes the DOM's existing authored HTML, so this remains a no-op
    // during normal editing. External rich-text changes (such as a lasso link)
    // must still repaint even when the contenteditable retained focus.
    if (canonicalRichText(authored.innerHTML) !== safeHtml) {
      editor.innerHTML = safeHtml;
      delete editor.dataset.wrapSignature;
    }
    // Every blank list row needs a real DOM caret host. Without it, repeated
    // empty bullets can collapse until lower rows cannot be clicked.
    ensureEditableListPlaceholders(editor);
    installWrapExclusions(editor);
    measureOverflow(editor, true);
    if (selectionRestore && selectionRestore.version !== restoredSelectionVersionRef.current) {
      restoreSelection(editor, selectionRestore);
      restoredSelectionVersionRef.current = selectionRestore.version;
      onSelectionRestored?.();
    }
  // Geometry values are intentionally expanded so wrapping and fit react to every resize.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html, availableHeight, layoutKey, overflow, JSON.stringify(wrapExclusions), selectionRestore]);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      installWrapExclusions(editor);
      measureOverflow(editor);
    });
    observer.observe(editor);
    return () => observer.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableHeight, overflow]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const remeasure = () => measureOverflow(editor, true);
    const fonts = typeof document !== "undefined" && "fonts" in document ? document.fonts : undefined;
    fonts?.addEventListener("loadingdone", remeasure);
    window.addEventListener("resize", remeasure);
    return () => {
      fonts?.removeEventListener("loadingdone", remeasure);
      window.removeEventListener("resize", remeasure);
    };
  // Font loading and viewport/device-scale changes can alter real glyph bounds.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableHeight, overflow, multiline]);

  const publish = () => {
    const editor = editorRef.current;
    if (!editor) return;
    ensureEditableListPlaceholders(editor);
    const authored = editor.cloneNode(true) as HTMLDivElement;
    authored.querySelectorAll("[data-wrap-exclusion]").forEach((node) => node.remove());
    const safeHtml = canonicalRichText(authored.innerHTML);
    onChange(safeHtml);
    measureOverflow(editor, true);
  };

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault();
    const htmlPayload = event.clipboardData.getData("text/html");
    const plainPayload = event.clipboardData.getData("text/plain");
    const safe = htmlPayload ? sanitizeRichText(htmlPayload) : plainTextToRichText(plainPayload);
    document.execCommand("insertHTML", false, safe);
    publish();
  };

  const activateAnchor = (anchor: HTMLAnchorElement) => {
    if (!onLinkActivate) return;
    onLinkActivate({
      noteId: anchor.dataset.noteId!,
      pageId: anchor.dataset.pageId,
      pdfPage: anchor.dataset.pdfPage ? Number(anchor.dataset.pdfPage) : undefined,
      objectId: anchor.dataset.objectId,
      sourceId: anchor.dataset.sourceId,
      targetKind: anchor.dataset.targetKind as InlineLinkTarget["targetKind"],
    });
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[data-note-id]");
    if (!anchor || !onLinkActivate) return;
    // Capture the mode at pointer-down. Focusing a passive editor can rerender
    // it before click, but that first reading-mode gesture should still follow
    // the link. A gesture that begins in edit mode must remain caret-first.
    pointerLinkEditsTextRef.current = document.activeElement === event.currentTarget;
    if (pointerLinkEditsTextRef.current) return;
    event.stopPropagation();
    onLinkPressStart?.({
      noteId: anchor.dataset.noteId!, pageId: anchor.dataset.pageId, pdfPage: anchor.dataset.pdfPage ? Number(anchor.dataset.pdfPage) : undefined, objectId: anchor.dataset.objectId,
      sourceId: anchor.dataset.sourceId, targetKind: anchor.dataset.targetKind as InlineLinkTarget["targetKind"],
    }, { x: event.clientX, y: event.clientY });
  };

  const handlePointerEnd = () => {
    if (pointerLinkEditsTextRef.current !== true) onLinkPressEnd?.();
  };

  const handlePointerCancel = () => {
    pointerLinkEditsTextRef.current = null;
    onLinkPressEnd?.();
  };

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[data-note-id]");
    if (!anchor || !onLinkActivate) return;
    const editsText = pointerLinkEditsTextRef.current ?? document.activeElement === event.currentTarget;
    pointerLinkEditsTextRef.current = null;
    event.preventDefault();
    event.stopPropagation();
    if (editsText) return;
    activateAnchor(anchor);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!multiline && event.key === "Enter") { event.preventDefault(); return; }
    if (multiline && event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const editor = event.currentTarget;
      const selection = window.getSelection();
      const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
      const nextRange = range ? changeListIndentAtRange(editor, range, event.shiftKey ? "outdent" : "indent") : null;
      if (nextRange) {
        event.preventDefault();
        event.stopPropagation();
        const restoreListCaret = () => {
          if (!editor.contains(nextRange.startContainer)) return;
          if (document.activeElement !== editor) editor.focus({ preventScroll: true });
          const currentSelection = window.getSelection();
          currentSelection?.removeAllRanges();
          currentSelection?.addRange(nextRange);
        };
        restoreListCaret();
        publish();
        queueMicrotask(restoreListCaret);
        window.requestAnimationFrame(restoreListCaret);
        return;
      }
    }
    if (multiline && event.key === "Enter" && !event.shiftKey) {
      const editor = event.currentTarget;
      const selection = window.getSelection();
      const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
      const nextRange = range ? enterInListAtRange(editor, range) : null;
      if (nextRange) {
        event.preventDefault();
        event.stopPropagation();
        const restoreListCaret = () => {
          if (!editor.contains(nextRange.startContainer)) return;
          if (document.activeElement !== editor) editor.focus({ preventScroll: true });
          const currentSelection = window.getSelection();
          currentSelection?.removeAllRanges();
          currentSelection?.addRange(nextRange);
        };
        restoreListCaret();
        publish();
        // Publishing schedules the controlled rich-text render. Reassert the
        // structural list boundary after that render so the next keystroke
        // starts in the new item rather than at the end of the previous one.
        queueMicrotask(restoreListCaret);
        window.requestAnimationFrame(restoreListCaret);
        return;
      }
    }
    const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[data-note-id]");
    if (!anchor || !onLinkActivate) return;
    if (event.key === "Enter" && event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      onLinkPreview?.({
        noteId: anchor.dataset.noteId!, pageId: anchor.dataset.pageId, pdfPage: anchor.dataset.pdfPage ? Number(anchor.dataset.pdfPage) : undefined, objectId: anchor.dataset.objectId,
        sourceId: anchor.dataset.sourceId, targetKind: anchor.dataset.targetKind as InlineLinkTarget["targetKind"],
      });
    }
  };

  return (
    <div
      ref={editorRef}
      id={`editor-${id}`}
      data-editor-id={id}
      className={className}
      data-overflow={overflow}
      data-multiline={multiline ? "true" : "false"}
      data-placeholder={placeholder}
      style={multiline
        ? { overflowWrap: "anywhere", wordBreak: "break-word", whiteSpace: "normal" }
        : { overflowWrap: "normal", wordBreak: "normal", whiteSpace: "nowrap" }}
      dir="ltr"
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={label}
      aria-multiline={multiline}
      spellCheck
      onInput={publish}
      onPaste={handlePaste}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerCancel}
      onFocus={(event) => onFocus?.(event.currentTarget)}
      onBlur={onBlur}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    />
  );
}
