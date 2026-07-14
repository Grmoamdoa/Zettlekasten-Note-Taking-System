"use client";

import DOMPurify from "dompurify";
import { ClipboardEvent, FocusEvent, KeyboardEvent, MouseEvent, PointerEvent, useLayoutEffect, useRef } from "react";
import { filterWrapExclusionsByTextPixels, TextPixelRect, TextWrapExclusion } from "./text-layout";

export type InlineLinkTarget = {
  noteId: string;
  pageId?: string;
  pdfPage?: number;
  objectId?: string;
  sourceId?: string;
  targetKind?: "workspace" | "folder" | "file" | "note" | "page" | "text" | "shape" | "stroke" | "image" | "pdf" | "region";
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
  onHeightRequest?: (height: number) => void;
};

const SANITIZE_OPTIONS = {
  ALLOWED_TAGS: ["p", "div", "br", "strong", "b", "em", "i", "u", "mark", "span", "a", "ul", "ol", "li"],
  ALLOWED_ATTR: ["href", "data-note-id", "data-page-id", "data-pdf-page", "data-object-id", "data-source-id", "data-target-kind", "class", "style"],
};

export const sanitizeRichText = (html: string) => {
  if (typeof window !== "undefined" && typeof DOMPurify.sanitize === "function") {
    return DOMPurify.sanitize(html, SANITIZE_OPTIONS);
  }
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+\s*=\s*(["']).*?\1/gi, "")
    .replace(/javascript:/gi, "");
};

export function plainTextToRichText(text: string) {
  const escaped = text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return escaped.split("\n").map((line) => `<div>${line || "<br>"}</div>`).join("");
}

export function RichTextBlock({ id, html, label, className, onChange, onFocus, onBlur, onLinkActivate, onLinkPressStart, onLinkPressEnd, onLinkPreview, wrapExclusions = [], availableHeight, onHeightRequest }: RichTextBlockProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const heightRequestRef = useRef(onHeightRequest);
  useLayoutEffect(() => { heightRequestRef.current = onHeightRequest; }, [onHeightRequest]);

  const installWrapExclusions = (editor: HTMLDivElement) => {
    const signature = JSON.stringify(wrapExclusions);
    if (editor.dataset.wrapSignature === signature) return;
    const selection = window.getSelection();
    const savedRange = selection?.rangeCount && editor.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : null;
    editor.querySelectorAll("[data-wrap-exclusion]").forEach((node) => node.remove());
    const editorRect = editor.getBoundingClientRect();
    const textPixels: TextPixelRect[] = [];
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      if (!node.data.trim() || node.parentElement?.closest("[data-wrap-exclusion]")) continue;
      for (const match of node.data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index ?? 0);
        range.setEnd(node, (match.index ?? 0) + match[0].length);
        if (typeof range.getClientRects !== "function") continue;
        for (const rect of range.getClientRects()) textPixels.push({
          left: rect.left - editorRect.left,
          top: rect.top - editorRect.top,
          right: rect.right - editorRect.left,
          bottom: rect.bottom - editorRect.top,
        });
      }
    }
    const measuredPixels = editorRect.width > 0 ? textPixels : [];
    const pixelExclusions = measuredPixels.length
      ? filterWrapExclusionsByTextPixels(wrapExclusions, measuredPixels, editorRect.width)
      : wrapExclusions;
    const totalHeight = Math.max(1, availableHeight ?? editor.clientHeight);
    (["left", "right"] as const).forEach((side) => {
      const items = pixelExclusions.filter((item) => item.side === side && item.width > 0 && item.height > 0);
      if (!items.length) return;
      const top = Math.max(0, Math.min(...items.map((item) => item.top)));
      const bottom = Math.min(totalHeight, Math.max(...items.map((item) => item.top + item.height)));
      const width = Math.max(...items.map((item) => item.width));
      const exclusion = document.createElement("span");
      exclusion.dataset.wrapExclusion = side;
      exclusion.contentEditable = "false";
      exclusion.setAttribute("aria-hidden", "true");
      exclusion.style.cssText = `float:${side};width:${width}px;height:${Math.max(0, bottom - top)}px;margin-top:${top}px;shape-outside:inset(0);pointer-events:none;`;
      editor.insertBefore(exclusion, editor.firstChild);
    });
    editor.dataset.wrapSignature = signature;
    if (savedRange && editor.contains(savedRange.commonAncestorContainer)) {
      selection?.removeAllRanges();
      selection?.addRange(savedRange);
    }
  };

  const measureOverflow = (editor: HTMLDivElement) => {
    if (!availableHeight || editor.clientHeight <= 0) return;
    if (editor.scrollHeight <= editor.clientHeight + 1) {
      // Safari scrolls contenteditable elements to the paste caret even after their
      // container grows. Once all content fits, return to the natural top edge so
      // the beginning of the pasted text is not left looking clipped.
      editor.scrollTop = 0;
      editor.scrollLeft = 0;
      return;
    }
    heightRequestRef.current?.(Math.ceil(availableHeight + editor.scrollHeight - editor.clientHeight + 2));
  };

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const safeHtml = sanitizeRichText(html);
    const authored = editor.cloneNode(true) as HTMLDivElement;
    authored.querySelectorAll("[data-wrap-exclusion]").forEach((node) => node.remove());
    // Typing publishes the DOM's existing authored HTML, so this remains a no-op
    // during normal editing. External rich-text changes (such as a lasso link)
    // must still repaint even when the contenteditable retained focus.
    if (authored.innerHTML !== safeHtml) {
      editor.innerHTML = safeHtml;
      delete editor.dataset.wrapSignature;
    }
    installWrapExclusions(editor);
    measureOverflow(editor);
  // Geometry values are intentionally expanded so wrapping and fit react to every resize.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html, availableHeight, JSON.stringify(wrapExclusions)]);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measureOverflow(editor));
    observer.observe(editor);
    return () => observer.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableHeight]);

  const publish = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const authored = editor.cloneNode(true) as HTMLDivElement;
    authored.querySelectorAll("[data-wrap-exclusion]").forEach((node) => node.remove());
    const safeHtml = sanitizeRichText(authored.innerHTML);
    onChange(safeHtml);
    measureOverflow(editor);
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
    event.stopPropagation();
    onLinkPressStart?.({
      noteId: anchor.dataset.noteId!, pageId: anchor.dataset.pageId, pdfPage: anchor.dataset.pdfPage ? Number(anchor.dataset.pdfPage) : undefined, objectId: anchor.dataset.objectId,
      sourceId: anchor.dataset.sourceId, targetKind: anchor.dataset.targetKind as InlineLinkTarget["targetKind"],
    }, { x: event.clientX, y: event.clientY });
  };

  const handlePointerEnd = () => onLinkPressEnd?.();

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[data-note-id]");
    if (!anchor || !onLinkActivate) return;
    event.preventDefault();
    event.stopPropagation();
    activateAnchor(anchor);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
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
      dir="ltr"
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={label}
      aria-multiline="true"
      spellCheck
      onInput={publish}
      onPaste={handlePaste}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onFocus={(event) => onFocus?.(event.currentTarget)}
      onBlur={onBlur}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    />
  );
}
