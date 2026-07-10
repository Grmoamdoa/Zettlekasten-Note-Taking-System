"use client";

import { ChevronLeft, ChevronRight, FileWarning } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type PdfPreviewProps = {
  sourceUrl: string;
  page: number;
  onPageChange: (page: number) => void;
  onPageCount?: (count: number) => void;
  label: string;
};

export function PdfPreview({ sourceUrl, page, onPageChange, onPageCount, label }: PdfPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageChangeRef = useRef(onPageChange);
  const pageCountRef = useRef(onPageCount);
  const [pageCount, setPageCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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

  return (
    <div className="pdf-object" aria-label={`${label}, PDF preview`}>
      {error ? (
        <div className="pdf-error" role="status"><FileWarning size={24} /><span>{error}</span></div>
      ) : (
        <div className="pdf-canvas-wrap">
          <canvas ref={canvasRef} aria-label={`${label}, page ${page}`} />
          {loading && <span className="pdf-loading">Rendering page…</span>}
        </div>
      )}
      <div className="pdf-pager">
        <button type="button" aria-label="Previous PDF page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft size={14} /></button>
        <span>Page {page}{pageCount ? ` / ${pageCount}` : ""}</span>
        <button type="button" aria-label="Next PDF page" disabled={!pageCount || page >= pageCount} onClick={() => onPageChange(page + 1)}><ChevronRight size={14} /></button>
      </div>
    </div>
  );
}
