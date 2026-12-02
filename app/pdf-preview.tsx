"use client";

/// <reference types="vite/client" />

import { ChevronLeft, ChevronRight, FileWarning, ZoomIn, ZoomOut } from "lucide-react";
import { FormEvent, WheelEvent as ReactWheelEvent, useEffect, useId, useRef, useState } from "react";
// Vite resolves this package asset query and emits the matched legacy worker;
// pdfjs-dist's declarations do not describe Vite's query-string module.
// @ts-expect-error Vite asset query import
import pdfWorkerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

type PdfPreviewProps = {
  sourceUrl: string;
  page: number;
  onPageChange: (page: number) => void;
  onPageCount?: (count: number) => void;
  onPageDimensions?: (dimensions: { width: number; height: number }) => void;
  label: string;
  presentation?: "object" | "template" | "viewer" | "peek";
};

type PdfDocumentSource = { url: string } | { data: Uint8Array };
type PdfPasswordRequest = {
  updatePassword: (password: string) => void;
  incorrect: boolean;
  sessionKey: string;
};

type PdfViewerFit = "whole-page" | "fit-width" | "custom";

/**
 * Object URLs created for IndexedDB-backed assets are valid in the browser,
 * but handing their URL directly to PDF.js makes the worker perform a second
 * fetch in a different execution context. Materialize blob URLs in the main
 * window first so the worker receives stable bytes. The URL fallback keeps
 * lightweight test doubles and browsers with a non-fetchable custom URL
 * scheme compatible with PDF.js' own URL handling.
 */
const resolvePdfDocumentSource = async (sourceUrl: string, signal: AbortSignal): Promise<PdfDocumentSource> => {
  if (!sourceUrl.startsWith("blob:")) return { url: sourceUrl };
  try {
    const response = await fetch(sourceUrl, { signal });
    if (!response.ok) throw new Error(`PDF asset request failed with ${response.status}`);
    return { data: new Uint8Array(await response.arrayBuffer()) };
  } catch (cause) {
    if (signal.aborted) throw cause;
    return { url: sourceUrl };
  }
};

export function PdfPreview({ sourceUrl, page, onPageChange, onPageCount, onPageDimensions, label, presentation = "object" }: PdfPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const passwordInputId = useId();
  const pageChangeRef = useRef(onPageChange);
  const pageCountRef = useRef(onPageCount);
  const pageDimensionsRef = useRef(onPageDimensions);
  const passwordAttemptRef = useRef(0);
  const [pageCount, setPageCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [passwordRequest, setPasswordRequest] = useState<PdfPasswordRequest | null>(null);
  const [passwordDraft, setPasswordDraft] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [viewZoom, setViewZoom] = useState(1);
  const [viewerFit, setViewerFit] = useState<PdfViewerFit>("whole-page");
  const passwordSessionKey = `${sourceUrl}:${page}`;

  useEffect(() => { pageChangeRef.current = onPageChange; }, [onPageChange]);
  useEffect(() => { pageCountRef.current = onPageCount; }, [onPageCount]);
  useEffect(() => { pageDimensionsRef.current = onPageDimensions; }, [onPageDimensions]);

  useEffect(() => {
    let cancelled = false;
    const sourceController = new AbortController();
    let loadingTask: { destroy: () => Promise<void> } | undefined;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | undefined;
    passwordAttemptRef.current = 0;

    const render = async () => {
      setLoading(true);
      setError(null);
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        // Keep the worker on the same legacy build as the API module. Vite's
        // ?url import emits the worker as a real build asset under vinext,
        // rather than constructing a path relative to a framework chunk.
        pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
        const task = pdfjs.getDocument(await resolvePdfDocumentSource(sourceUrl, sourceController.signal));
        loadingTask = task;
        task.onPassword = (updatePassword: (password: string) => void, reason: number) => {
          if (cancelled) return;
          const incorrect = passwordAttemptRef.current > 0 || reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD;
          passwordAttemptRef.current += 1;
          setPasswordDraft("");
          setPasswordError(null);
          setPasswordRequest({ updatePassword, incorrect, sessionKey: passwordSessionKey });
          setLoading(false);
        };
        const document = await task.promise;
        if (cancelled) return;
        setPageCount(document.numPages);
        pageCountRef.current?.(document.numPages);
        const safePage = Math.max(1, Math.min(page, document.numPages));
        if (safePage !== page) pageChangeRef.current(safePage);
        const pdfPage = await document.getPage(safePage);
        if (cancelled) return;
        const viewport = pdfPage.getViewport({ scale: 1.35 });
        pageDimensionsRef.current?.({ width: viewport.width, height: viewport.height });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) return;
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.aspectRatio = `${viewport.width} / ${viewport.height}`;
        const scaledViewport = pdfPage.getViewport({ scale: 1.35 * ratio });
        renderTask = pdfPage.render({ canvas, canvasContext: context, viewport: scaledViewport });
        await renderTask.promise;
        if (!cancelled) setLoading(false);
      } catch (cause) {
        if (cancelled || (cause instanceof Error && cause.name === "RenderingCancelledException")) return;
        setError(cause instanceof Error && cause.name === "PasswordException"
          ? "This PDF is password-protected. Enter its password to continue."
          : "This PDF could not be rendered.");
        setLoading(false);
      }
    };

    void render();
    return () => {
      cancelled = true;
      sourceController.abort();
      renderTask?.cancel();
      void loadingTask?.destroy();
    };
  }, [page, passwordSessionKey, sourceUrl]);

  const updateViewZoom = (nextZoom: number, center?: { x: number; y: number }) => {
    const wrap = canvasWrapRef.current;
    const zoom = Math.max(.5, Math.min(4, nextZoom));
    setViewerFit("custom");
    if (!wrap || !center) {
      setViewZoom(zoom);
      return;
    }
    const rect = wrap.getBoundingClientRect();
    const contentX = (wrap.scrollLeft + center.x - rect.left) / viewZoom;
    const contentY = (wrap.scrollTop + center.y - rect.top) / viewZoom;
    setViewZoom(zoom);
    window.requestAnimationFrame(() => {
      const current = canvasWrapRef.current;
      if (!current) return;
      current.scrollLeft = contentX * zoom - (center.x - rect.left);
      current.scrollTop = contentY * zoom - (center.y - rect.top);
    });
  };

  const applyViewerFit = (fit: Exclude<PdfViewerFit, "custom">) => {
    setViewerFit(fit);
    setViewZoom(1);
    window.requestAnimationFrame(() => {
      const wrap = canvasWrapRef.current;
      if (!wrap) return;
      wrap.scrollLeft = 0;
      wrap.scrollTop = 0;
    });
  };

  const handleViewerWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (presentation !== "viewer" || (!event.ctrlKey && !event.metaKey)) return;
    event.preventDefault();
    updateViewZoom(viewZoom * Math.exp(-event.deltaY * .01), { x: event.clientX, y: event.clientY });
  };

  const activePasswordRequest = passwordRequest?.sessionKey === passwordSessionKey ? passwordRequest : null;

  const submitPassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const request = activePasswordRequest;
    if (!request) return;
    if (!passwordDraft) {
      setPasswordError("Enter the PDF password to continue.");
      return;
    }
    setPasswordRequest(null);
    setPasswordError(null);
    setLoading(true);
    request.updatePassword(passwordDraft);
  };

  return (
    <div className={`pdf-object ${presentation === "template" ? "pdf-page-template" : presentation === "viewer" ? "pdf-full-view" : presentation === "peek" ? "pdf-peek-preview" : ""}`} aria-label={`${label}, PDF ${presentation === "template" ? "page template" : presentation === "viewer" ? "viewer" : "preview"}`}>
      {activePasswordRequest ? (
        <form className="pdf-error pdf-password-prompt" aria-label={`Password required for ${label}`} onSubmit={submitPassword}>
          <FileWarning size={24} />
          <label htmlFor={passwordInputId}>PDF password</label>
          <input
            id={passwordInputId}
            type="password"
            autoFocus
            required
            value={passwordDraft}
            aria-describedby={passwordError || activePasswordRequest.incorrect ? `${passwordInputId}-message` : undefined}
            onChange={(event) => { setPasswordDraft(event.target.value); setPasswordError(null); }}
          />
          {(activePasswordRequest.incorrect || passwordError) && <span id={`${passwordInputId}-message`} role="alert">{passwordError ?? "That password was incorrect. Try again."}</span>}
          <button type="submit">Unlock PDF</button>
        </form>
      ) : error ? (
        <div className="pdf-error" role="status"><FileWarning size={24} /><span>{error}</span></div>
      ) : (
        <div ref={canvasWrapRef} className="pdf-canvas-wrap" onWheel={handleViewerWheel} style={presentation === "viewer" ? { placeItems: viewerFit === "fit-width" || viewZoom > 1 ? "start" : "center" } : undefined}>
          <canvas ref={canvasRef} aria-label={`${label}, page ${page}`} style={presentation === "viewer" ? {
            width: viewerFit === "fit-width" ? "100%" : `${viewZoom * 100}%`,
            height: viewerFit === "fit-width" ? "auto" : `${viewZoom * 100}%`,
            position: viewerFit === "fit-width" || viewZoom > 1 ? "relative" : "absolute",
            inset: viewerFit === "fit-width" || viewZoom > 1 ? "auto" : 0,
            minWidth: 0,
            minHeight: 0,
            maxWidth: "none",
            maxHeight: "none",
            objectFit: "contain",
            marginInline: viewerFit === "whole-page" || (viewerFit === "custom" && viewZoom <= 1) ? "auto" : 0,
          } : undefined} />
          {loading && <span className="pdf-loading">Rendering page…</span>}
        </div>
      )}
      {presentation !== "template" && presentation !== "peek" && <div className="pdf-pager">
        <button type="button" aria-label="Previous PDF page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft size={14} /></button>
        <span>Page {page}{pageCount ? ` / ${pageCount}` : ""}</span>
        <button type="button" aria-label="Next PDF page" disabled={!pageCount || page >= pageCount} onClick={() => onPageChange(page + 1)}><ChevronRight size={14} /></button>
        {presentation === "viewer" && <div className="pdf-fit-controls" aria-label="PDF fit controls">
          <button type="button" aria-pressed={viewerFit === "fit-width"} onClick={() => applyViewerFit("fit-width")}>Fit width</button>
          <button type="button" aria-pressed={viewerFit === "whole-page"} onClick={() => applyViewerFit("whole-page")}>Whole page</button>
        </div>}
        {presentation === "viewer" && <div className="pdf-zoom-controls" aria-label="PDF zoom controls">
          <button type="button" aria-label="Zoom out of PDF" onClick={() => updateViewZoom(viewZoom - .2)}><ZoomOut size={14} /></button>
          <button type="button" aria-label="Reset PDF zoom" onClick={() => applyViewerFit("whole-page")}>{Math.round(viewZoom * 100)}%</button>
          <button type="button" aria-label="Zoom into PDF" onClick={() => updateViewZoom(viewZoom + .2)}><ZoomIn size={14} /></button>
        </div>}
      </div>}
    </div>
  );
}
