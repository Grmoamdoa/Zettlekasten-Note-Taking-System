import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createElement } from "react";

const pdfjs = vi.hoisted(() => ({
  GlobalWorkerOptions: { workerSrc: "" },
  OPS: { constructPath: 77 },
  getDocument: vi.fn(),
}));

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => pdfjs);

import {
  analyzeImageTemplate,
  analyzePdfTemplate,
  analyzeRasterInWorker,
  cachedAnalysis,
  clearTemplateAnalysisCache,
  templateAnalysisCacheKey,
} from "../app/template-analysis";
import { Workspace } from "../app/workspace";

const sourcePixels = (width: number, height: number) => {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  // A rendered horizontal rule makes the PDF raster pass observable without
  // relying on a browser canvas implementation.
  for (let x = Math.floor(width * .15); x < Math.floor(width * .85); x += 1) {
    const offset = (Math.floor(height * .55) * width + x) * 4;
    data[offset] = 0; data[offset + 1] = 0; data[offset + 2] = 0;
  }
  return data;
};

const viewportFor = (scale: number) => ({
  width: 300 * scale,
  height: 200 * scale,
  // Deliberately include a crop/rotation-like offset: direct height-y flipping
  // would produce a different result.
  convertToViewportRectangle: ([x1, y1, x2, y2]: [number, number, number, number]) => [
    (x1 + 20) * scale,
    (190 - y2) * scale,
    (x2 + 20) * scale,
    (190 - y1) * scale,
  ],
  convertToViewportPoint: (x: number, y: number) => [
    (x + 20) * scale,
    (190 - y) * scale,
  ],
});

function pdfPage(pageNumber: number, render = vi.fn(() => ({ cancel: vi.fn(), promise: Promise.resolve() }))) {
  return {
    getViewport: ({ scale }: { scale: number }) => viewportFor(scale),
    getAnnotations: vi.fn(async () => pageNumber === 1 ? [{ subtype: "Widget", fieldName: "Applicant", rect: [10, 20, 110, 40], multiLine: false }] : [{ subtype: "Widget", fieldName: "Notes", rect: [20, 65, 180, 110], multiLine: true }]),
    getTextContent: vi.fn(async () => ({ items: [{ str: pageNumber === 1 ? "Reference:" : "Comments:", transform: [1, 0, 0, 1, 14, 86], width: 70 }] })),
    getOperatorList: vi.fn(async () => ({ fnArray: [77], argsArray: [[[], [50, 92, 270, 92]]] })),
    render,
  };
}

function twoPageDocument() {
  const firstRender = vi.fn(() => ({ cancel: vi.fn(), promise: Promise.resolve() }));
  const secondRender = vi.fn(() => ({ cancel: vi.fn(), promise: Promise.resolve() }));
  const pages = [pdfPage(1, firstRender), pdfPage(2, secondRender)];
  const destroy = vi.fn();
  pdfjs.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 2, getPage: vi.fn(async (page: number) => pages[page - 1]) }), destroy });
  return { pages, firstRender, secondRender, destroy };
}

class ControlledWorker {
  static instances: ControlledWorker[] = [];
  onmessage: ((event: MessageEvent<{ type: "progress"; value: number } | { type: "result"; suggestions: []; guides: [] }>) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();

  constructor() { ControlledWorker.instances.push(this); }

  emit(data: { type: "progress"; value: number } | { type: "result"; suggestions: []; guides: [] }) {
    this.onmessage?.({ data } as MessageEvent<typeof data>);
  }
}

class PendingImage {
  static instances: PendingImage[] = [];
  decoding = "";
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private value = "";

  constructor() { PendingImage.instances.push(this); }

  set src(value: string) { this.value = value; }
  get src() { return this.value; }
  get naturalWidth() { return 600; }
  get naturalHeight() { return 400; }
}

beforeEach(() => {
  clearTemplateAnalysisCache();
  pdfjs.getDocument.mockReset();
  ControlledWorker.instances = [];
  PendingImage.instances = [];
  vi.restoreAllMocks();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ({
    getImageData: (_x: number, _y: number, width: number, height: number) => ({ data: sourcePixels(width, height) }),
  } as unknown as CanvasRenderingContext2D));
});

afterEach(() => {
  clearTemplateAnalysisCache();
  vi.unstubAllGlobals();
});

async function openSystemNote(user: ReturnType<typeof userEvent.setup>) {
  if (!screen.queryByRole("complementary", { name: "Workspace" })) await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  await screen.findByRole("tree", { name: "Files and folders" });
  await user.dblClick(screen.getByTestId("note-systems-note"));
}

describe("local template analysis", () => {
  it("does not assign text boxes to PDF checkboxes, signatures, or choice widgets", async () => {
    const fixture = twoPageDocument();
    vi.stubGlobal("Worker", undefined);
    fixture.pages[0].getAnnotations.mockResolvedValue([
      { subtype: "Widget", fieldType: "Tx", fieldName: "Answer", rect: [10, 20, 110, 40], multiLine: false },
      ...["Btn", "Sig", "Ch"].map((fieldType) => ({ subtype: "Widget", fieldType, fieldName: fieldType, rect: [10, 50, 110, 70], multiLine: false })),
    ] as unknown as Awaited<ReturnType<typeof fixture.pages[0]["getAnnotations"]>>);
    const result = await analyzePdfTemplate({ assetIdentity: "mixed-widgets", sourceUrl: "blob:widgets", page: 1 });
    expect(result.suggestions.filter(s => s.origin === "pdf-form").map(s => s.field.name)).toEqual(["Answer"]);
  });
  it("uses exact viewport transforms across two source pages and caches each page result", async () => {
    const fixture = twoPageDocument();
    vi.stubGlobal("Worker", undefined);
    const progress: number[] = [];

    const first = await analyzePdfTemplate({ assetIdentity: "two-page-form", sourceUrl: "blob:form", page: 1, onProgress: (value) => progress.push(value) });
    const second = await analyzePdfTemplate({ assetIdentity: "two-page-form", sourceUrl: "blob:form", page: 2 });

    expect(first.sourcePageCount).toBe(2);
    expect(second.sourcePageCount).toBe(2);
    expect(first.sourcePage).toBe(1);
    expect(second.sourcePage).toBe(2);
    expect(first.suggestions.map((suggestion) => suggestion.origin)).toEqual(expect.arrayContaining(["pdf-form", "pdf-vector", "raster"]));
    expect(second.suggestions.find((suggestion) => suggestion.origin === "pdf-form")?.field.multiline).toBe(true);
    // The widget starts at viewport x=30, y=150, so this proves the PDF.js
    // conversion was used instead of a source-height y flip.
    expect(first.suggestions.find((suggestion) => suggestion.origin === "pdf-form")?.field.rect).toMatchObject({ x: 82, y: 795, width: 273.3333333333333, height: 106 });
    expect(progress).toEqual(expect.arrayContaining([.05, .2, .42, .58]));
    expect(fixture.firstRender).toHaveBeenCalledTimes(1);
    expect(fixture.secondRender).toHaveBeenCalledTimes(1);

    await analyzePdfTemplate({ assetIdentity: "two-page-form", sourceUrl: "blob:form", page: 1 });
    expect(fixture.firstRender).toHaveBeenCalledTimes(1);
    clearTemplateAnalysisCache("two-page-form");
    await analyzePdfTemplate({ assetIdentity: "two-page-form", sourceUrl: "blob:form", page: 1 });
    expect(fixture.firstRender).toHaveBeenCalledTimes(2);
  });

  it("reads PDF.js text chunks through getReader without calling getTextContent", async () => {
    const fixture = twoPageDocument();
    vi.stubGlobal("Worker", undefined);
    let chunk = 0;
    const reader = {
      read: vi.fn(async () => chunk++ === 0
        ? { done: false, value: { items: [{ str: "Stream label", transform: [1, 0, 0, 1, 14, 86], width: 70 }] } }
        : { done: true }),
      releaseLock: vi.fn(),
    };
    const streamTextContent = vi.fn(() => ({ getReader: () => reader }));
    Object.assign(fixture.pages[0], { streamTextContent });

    await analyzePdfTemplate({ assetIdentity: "reader-stream", sourceUrl: "blob:reader-stream", page: 1 });

    expect(streamTextContent).toHaveBeenCalledOnce();
    expect(fixture.pages[0].getTextContent).not.toHaveBeenCalled();
    expect(reader.read).toHaveBeenCalledTimes(2);
    expect(reader.releaseLock).toHaveBeenCalledOnce();
  });

  it("reports worker progress, caches completed results, and terminates aborted work without caching it", async () => {
    vi.stubGlobal("Worker", ControlledWorker);
    const progress: number[] = [];
    const pixels = { width: 40, height: 30, data: new Uint8ClampedArray(40 * 30 * 4).fill(255) };
    const complete = analyzeRasterInWorker({ assetIdentity: "worker-complete", page: 1, pixels, onProgress: (value) => progress.push(value) });
    const worker = ControlledWorker.instances[0];
    worker.emit({ type: "progress", value: .5 });
    worker.emit({ type: "result", suggestions: [], guides: [] });
    const result = await complete;
    expect(progress).toEqual([.05, .5]);
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(cachedAnalysis(result.cacheKey)).toEqual(result);

    const controller = new AbortController();
    const aborted = analyzeRasterInWorker({ assetIdentity: "worker-abort", page: 1, pixels, signal: controller.signal });
    const abortedWorker = ControlledWorker.instances[1];
    controller.abort();
    await expect(aborted).rejects.toMatchObject({ name: "AbortError" });
    expect(abortedWorker.terminate).toHaveBeenCalledOnce();
    expect(cachedAnalysis(templateAnalysisCacheKey("worker-abort", 1, { width: 40, height: 30 }))).toBeUndefined();
  });

  it("cancels PDF document loading and image loading without retaining an analysis result", async () => {
    const destroy = vi.fn();
    pdfjs.getDocument.mockReturnValue({ promise: new Promise(() => undefined), destroy });
    const pdfController = new AbortController();
    const pdf = analyzePdfTemplate({ assetIdentity: "cancelled-pdf", sourceUrl: "blob:pending", page: 1, signal: pdfController.signal });
    await vi.waitFor(() => expect(pdfjs.getDocument).toHaveBeenCalledOnce());
    pdfController.abort();
    await expect(pdf).rejects.toMatchObject({ name: "AbortError" });
    expect(destroy).toHaveBeenCalled();
    expect(cachedAnalysis(templateAnalysisCacheKey("cancelled-pdf", 1, { width: 300, height: 200 }))).toBeUndefined();

    vi.stubGlobal("Image", PendingImage);
    const imageController = new AbortController();
    const image = analyzeImageTemplate({ assetIdentity: "cancelled-image", sourceUrl: "blob:pending-image", signal: imageController.signal });
    imageController.abort();
    await expect(image).rejects.toMatchObject({ name: "AbortError" });
    expect(PendingImage.instances[0]?.src).toBe("");
    expect(cachedAnalysis(templateAnalysisCacheKey("cancelled-image", 1, { width: 600, height: 400 }))).toBeUndefined();
  });

  it("leaves an imported PNG template with no generated fields when review analysis is cancelled", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("Image", PendingImage);
    render(createElement(Workspace));
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);

    await user.upload(screen.getByLabelText("Notebook template file input"), new File(["png"], "cancelled.png", { type: "image/png" }));
    await user.click(await screen.findByRole("button", { name: /Suggest writing fields/ }));
    const progress = await screen.findByRole("dialog", { name: /Reviewing source page 1 of 1/ });
    expect(document.querySelectorAll('[data-testid^="object-"]')).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Cancel analysis" }));
    await waitFor(() => expect(progress).not.toBeInTheDocument());
    expect(document.querySelectorAll('[data-testid^="object-"]')).toHaveLength(0);
    expect(screen.queryByRole("dialog", { name: /Writing layout/ })).not.toBeInTheDocument();
  });

  it("leaves an imported PDF template with no generated fields when review analysis is cancelled", async () => {
    const user = userEvent.setup();
    const destroy = vi.fn();
    pdfjs.getDocument.mockReturnValue({ promise: new Promise(() => undefined), destroy });
    render(createElement(Workspace));
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);

    await user.upload(screen.getByLabelText("Notebook template file input"), new File(["pdf"], "cancelled.pdf", { type: "application/pdf" }));
    await user.click(await screen.findByRole("button", { name: /Suggest writing fields/ }));
    const progress = await screen.findByRole("dialog", { name: /Reviewing source page 1 of 1/ });
    expect(document.querySelectorAll('[data-testid^="object-"]')).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Cancel analysis" }));
    await waitFor(() => expect(progress).not.toBeInTheDocument());
    expect(document.querySelectorAll('[data-testid^="object-"]')).toHaveLength(0);
    expect(destroy).toHaveBeenCalled();
  });
});
