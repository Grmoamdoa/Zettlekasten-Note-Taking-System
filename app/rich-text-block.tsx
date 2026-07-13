"use client";

import DOMPurify from "dompurify";
import { ClipboardEvent, FocusEvent, MouseEvent, PointerEvent, useLayoutEffect, useRef } from "react";

export type InlineLinkTarget = {
  noteId: string;
  pageId?: string;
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
};

const SANITIZE_OPTIONS = {
  ALLOWED_TAGS: ["p", "div", "br", "strong", "b", "em", "i", "u", "mark", "span", "a", "ul", "ol", "li"],
  ALLOWED_ATTR: ["href", "data-note-id", "data-page-id", "data-object-id", "data-source-id", "data-target-kind", "class", "style"],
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

export function RichTextBlock({ id, html, label, className, onChange, onFocus, onBlur, onLinkActivate }: RichTextBlockProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const pointerActivatedAnchorRef = useRef<HTMLAnchorElement | null>(null);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor || document.activeElement === editor) return;
    const safeHtml = sanitizeRichText(html);
    if (editor.innerHTML !== safeHtml) editor.innerHTML = safeHtml;
  }, [html]);

  const publish = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const safeHtml = sanitizeRichText(editor.innerHTML);
    if (editor.innerHTML !== safeHtml) editor.innerHTML = safeHtml;
    onChange(safeHtml);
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
      objectId: anchor.dataset.objectId,
      sourceId: anchor.dataset.sourceId,
      targetKind: anchor.dataset.targetKind as InlineLinkTarget["targetKind"],
    });
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[data-note-id]");
    if (!anchor || !onLinkActivate) return;
    event.preventDefault();
    event.stopPropagation();
    pointerActivatedAnchorRef.current = anchor;
    activateAnchor(anchor);
  };

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[data-note-id]");
    if (!anchor || !onLinkActivate) return;
    event.preventDefault();
    event.stopPropagation();
    if (pointerActivatedAnchorRef.current === anchor) {
      pointerActivatedAnchorRef.current = null;
      return;
    }
    activateAnchor(anchor);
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
      onFocus={(event) => onFocus?.(event.currentTarget)}
      onBlur={onBlur}
      onClick={handleClick}
    />
  );
}
