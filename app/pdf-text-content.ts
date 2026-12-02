export type PdfTextItem = {
  str?: string;
  transform?: number[];
  width?: number;
};

export type PdfTextContent = {
  items: PdfTextItem[];
  styles?: Record<string, unknown>;
  lang?: string | null;
};

type PdfTextChunk = {
  items?: PdfTextItem[];
  styles?: Record<string, unknown>;
  lang?: string | null;
};

type PdfTextReader = {
  read: () => Promise<{ done: boolean; value?: PdfTextChunk }>;
  cancel?: (reason?: unknown) => Promise<void> | void;
  releaseLock?: () => void;
};

type PdfTextReadableStream = {
  getReader?: () => PdfTextReader;
};

export type PdfTextContentPage = {
  isPureXfa?: boolean;
  streamTextContent?: () => unknown;
  getTextContent?: () => Promise<PdfTextContent>;
};

const abortError = () => new DOMException("Analysis cancelled", "AbortError");

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw abortError();
}

function fallbackTextContent(page: PdfTextContentPage, signal?: AbortSignal): Promise<PdfTextContent> {
  throwIfAborted(signal);
  if (typeof page.getTextContent !== "function") return Promise.resolve({ items: [] });
  if (!signal) return page.getTextContent();

  let removeAbortListener = () => {};
  const abort = new Promise<never>((_, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
    removeAbortListener = () => signal.removeEventListener("abort", onAbort);
  });
  return Promise.race([page.getTextContent(), abort]).finally(removeAbortListener);
}

/**
 * Reads PDF.js text chunks without relying on ReadableStream async iteration.
 * PDF.js's getTextContent uses `for await`, which is unavailable in some
 * browsers even though the stream reader API is present.
 */
export async function readPdfTextContent(page: PdfTextContentPage, signal?: AbortSignal): Promise<PdfTextContent> {
  throwIfAborted(signal);

  // PDF.js uses getTextContent for pure XFA pages so it can convert the XFA
  // tree into text items. Keep that path, and retain the fallback for the
  // minimal page doubles used by callers/tests that predate streamTextContent.
  if (page.isPureXfa === true || typeof page.streamTextContent !== "function") {
    return fallbackTextContent(page, signal);
  }

  const readableStream = page.streamTextContent() as PdfTextReadableStream | null | undefined;
  if (!readableStream || typeof readableStream.getReader !== "function") {
    return fallbackTextContent(page, signal);
  }

  const reader = readableStream.getReader();
  const items: PdfTextItem[] = [];
  const styles: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  let lang: string | null = null;
  let aborted = false;
  let cancelPromise: Promise<void> | undefined;
  let removeAbortListener = () => {};

  const cancelReader = () => {
    if (cancelPromise) return cancelPromise;
    try {
      cancelPromise = Promise.resolve(reader.cancel?.(abortError())).catch(() => undefined);
    } catch {
      cancelPromise = Promise.resolve();
    }
    return cancelPromise;
  };

  const abort = new Promise<never>((_, reject) => {
    if (!signal) return;
    const onAbort = () => {
      aborted = true;
      void cancelReader();
      reject(abortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    removeAbortListener = () => signal.removeEventListener("abort", onAbort);
  });

  try {
    while (true) {
      const result = signal ? await Promise.race([reader.read(), abort]) : await reader.read();
      if (signal?.aborted || aborted) throw abortError();
      if (result.done) break;
      const chunk = result.value;
      if (!chunk) continue;
      if (Array.isArray(chunk.items)) items.push(...chunk.items);
      if (chunk.styles && typeof chunk.styles === "object") Object.assign(styles, chunk.styles);
      if (lang === null && typeof chunk.lang === "string") lang = chunk.lang;
    }
    return { items, styles, lang };
  } catch (error) {
    if (signal?.aborted || aborted) {
      void cancelReader();
      throw abortError();
    }
    throw error;
  } finally {
    removeAbortListener();
    try {
      reader.releaseLock?.();
    } catch {
      // A failing stream must not mask its original error with releaseLock().
    }
  }
}
