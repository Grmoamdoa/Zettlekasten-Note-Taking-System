"use client";

import { ChevronLeft, ChevronRight, FileWarning, ZoomIn, ZoomOut } from "lucide-react";
import { WheelEvent as ReactWheelEvent, useEffect, useRef, useState } from "react";

type PdfPreviewProps = {
  sourceUrl: string;
  page: number;
  onPageChange: (page: number) => void;
  onPageCount?: (count: number) => void;
  label: string;
  presentation?: "object" | "template" | "viewer" | "peek";
};

export function PdfPreview({ sourceUrl, page, onPageChange, onPageCount, label, presentation = "object" }: PdfPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const pageChangeRef = useRef(onPageChange);
  const pageCountRef = useRef(onPageCount);
  const [pageCount, setPageCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewZoom, setViewZoom] = useState(1);

  useEffect(() => { pageChangeRef.current = onPageChange; }, [onPageChange]);
  useEffect(() => { pageCountRef.current = onPageCount; }, [onPageCount]);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | undefined;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | undefined;

    const render = async () => {
      setLoading(true);
      setError(null);
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        const task = pdfjs.getDocument({ url: sourceUrl });
        loadingTask = task;
        const document = await task.promise;
        if (cancelled) return;
        setPageCount(document.numPages);
        pageCountRef.current?.(document.numPages);
        const safePage = Math.max(1, Math.min(page, document.numPages));
        if (safePage !== page) pageChangeRef.current(safePage);
        const pdfPage = await document.getPage(safePage);
        if (cancelled) return;
        const viewport = pdfPage.getViewport({ scale: 1.35 });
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
        setError("This PDF could not be rendered.");
        setLoading(false);
      }
    };

    void render();
    return () => {
      cancelled = true;
      renderTask?.cancel();
      void loadingTask?.destroy();
    };
  }, [sourceUrl, page]);

  const updateViewZoom = (nextZoom: number, center?: { x: number; y: number }) => {
    const wrap = canvasWrapRef.current;
    const zoom = Math.max(.5, Math.min(4, nextZoom));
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

  const handleViewerWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (presentation !== "viewer" || (!event.ctrlKey && !event.metaKey)) return;
    event.preventDefault();
    updateViewZoom(viewZoom * Math.exp(-event.deltaY * .01), { x: event.clientX, y: event.clientY });
  };

  return (
    <div className={`pdf-object ${presentation === "template" ? "pdf-page-template" : presentation === "viewer" ? "pdf-full-view" : presentation === "peek" ? "pdf-peek-preview" : ""}`} aria-label={`${label}, PDF ${presentation === "template" ? "page template" : presentation === "viewer" ? "viewer" : "preview"}`}>
      {error ? (
        <div className="pdf-error" role="status"><FileWarning size={24} /><span>{error}</span></div>
      ) : (
        <div ref={canvasWrapRef} className="pdf-canvas-wrap" onWheel={handleViewerWheel}>
          <canvas ref={canvasRef} aria-label={`${label}, page ${page}`} style={presentation === "viewer" ? { width: `${viewZoom * 100}%`, marginInline: viewZoom <= 1 ? "auto" : 0 } : undefined} />
          {loading && <span className="pdf-loading">Rendering page…</span>}
        </div>
      )}
      {presentation !== "template" && presentation !== "peek" && <div className="pdf-pager">
        <button type="button" aria-label="Previous PDF page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft size={14} /></button>
        <span>Page {page}{pageCount ? ` / ${pageCount}` : ""}</span>
        <button type="button" aria-label="Next PDF page" disabled={!pageCount || page >= pageCount} onClick={() => onPageChange(page + 1)}><ChevronRight size={14} /></button>
        {presentation === "viewer" && <div className="pdf-zoom-controls" aria-label="PDF zoom controls">
          <button type="button" aria-label="Zoom out of PDF" onClick={() => updateViewZoom(viewZoom - .2)}><ZoomOut size={14} /></button>
          <button type="button" aria-label="Reset PDF zoom" onClick={() => { setViewZoom(1); if (canvasWrapRef.current) { canvasWrapRef.current.scrollLeft = 0; canvasWrapRef.current.scrollTop = 0; } }}>{Math.round(viewZoom * 100)}%</button>
          <button type="button" aria-label="Zoom into PDF" onClick={() => updateViewZoom(viewZoom + .2)}><ZoomIn size={14} /></button>
        </div>}
      </div>}
    </div>
  );
}
