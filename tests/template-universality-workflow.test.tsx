import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Workspace, workspaceStorage } from "../app/workspace";
import { analyzeRasterPixels, normalizeAnalysisResult, type RasterPixels } from "../app/template-analysis";
import { formatUnifiedFieldSuggestions } from "../app/template-suggestion-layout";
import { starterWorkspace } from "../app/starter-workspace";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "template-analysis");
const cases = [
  { name: "simple-ruled.png", label: "ruled" },
  { name: "boxed-merged-form.png", label: "boxed" },
  { name: "colored-antialiased-form.png", label: "colored" },
  ...["portrait-journal", "landscape-week-board", "square-habit-tracker", "legal-project-intake", "dark-meeting-grid"].map((label) => ({ name: `future-random/${label}.png`, label })),
] as const;

async function loadRaster(name: string): Promise<RasterPixels> {
  const image = sharp(join(fixtures, name));
  const metadata = await image.metadata();
  const scale = Math.max(1, Math.min(2, 1400 / Math.max(metadata.width ?? 1, metadata.height ?? 1)));
  const decoded = await image.resize(Math.round((metadata.width ?? 1) * scale), Math.round((metadata.height ?? 1) * scale)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) };
}

let activePixels: RasterPixels;

class FixtureImage {
  decoding = "";
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;

  get naturalWidth() { return activePixels.width; }
  get naturalHeight() { return activePixels.height; }
  set src(_value: string) { queueMicrotask(() => this.onload?.()); }
}

class RasterWorker {
  onmessage: ((event: MessageEvent<{ type: "result"; suggestions: ReturnType<typeof analyzeRasterPixels>["suggestions"]; guides: ReturnType<typeof analyzeRasterPixels>["guides"] }>) => void) | null = null;
  onerror: (() => void) | null = null;
  terminate = vi.fn();

  postMessage = vi.fn((message: { pixels: RasterPixels; source: { width: number; height: number } }) => {
    const analyzed = analyzeRasterPixels(structuredClone(message.pixels), message.source);
    queueMicrotask(() => this.onmessage?.({ data: { type: "result", ...analyzed } } as MessageEvent));
  });
}

const openSystemNote = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByRole("navigation", { name: "Current location" });
  if (!screen.queryByRole("complementary", { name: "Workspace" })) await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  await screen.findByRole("tree", { name: "Files and folders" });
  await user.dblClick(screen.getByTestId("note-systems-note"));
};

beforeEach(async () => {
  await workspaceStorage.clearWorkspace(true);
  window.localStorage.clear();
  vi.stubGlobal("Image", FixtureImage);
  vi.stubGlobal("Worker", RasterWorker);
  vi.spyOn(URL, "createObjectURL").mockImplementation((value) => `blob:fixture-${(value as File).name}`);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ({
    drawImage: vi.fn(),
    getImageData: () => ({ data: activePixels.data }),
  } as unknown as CanvasRenderingContext2D));
});

describe("universal raster template workflow", () => {
  it.each(cases)("imports, reviews, and applies the $label template geometry", async ({ name }) => {
    activePixels = await loadRaster(name);
    const analysis = analyzeRasterPixels(activePixels);
    const expected = formatUnifiedFieldSuggestions(normalizeAnalysisResult({ ...analysis, cacheKey: name, sourcePage: 1, warnings: [] }).suggestions).filter((suggestion) => suggestion.selected);
    expect(expected.length).toBeGreaterThan(0);

    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);

    const input = screen.getByLabelText("Notebook template file input");
    const bytes = await readFile(join(fixtures, name));
    await user.upload(input, new File([bytes], name, { type: "image/png" }));
    await user.click(await screen.findByRole("button", { name: /^Background only/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Page settings" })).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Page settings" }));
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    await user.click(screen.getByRole("button", { name: "Suggest fields" }));

    const designer = await screen.findByRole("dialog", { name: "Design writing layout" });
    const review = within(designer).getByRole("region", { name: "Suggested fields" });
    expect(within(review).getAllByRole("button", { name: "Reject" })).toHaveLength(expected.length);
    expect(within(designer).getByRole("img", { name: "Imported template" })).toHaveAttribute("src", `blob:fixture-${name}`);

    await user.click(within(designer).getByRole("button", { name: "Save layout" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Design writing layout" })).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Page settings" }));
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    await user.click(screen.getByRole("button", { name: "Apply layout" }));
    await user.click(screen.getByRole("button", { name: "Apply safely" }));

    await waitFor(async () => {
      const loaded = await workspaceStorage.loadWorkspace(starterWorkspace);
      const page = loaded.workspace.notes[0].pages[0];
      const layout = loaded.workspace.templateLayouts.at(-1);
      const generated = page.blocks.filter((block) => block.templateField?.layoutId === layout?.id);
      expect(layout).toBeDefined();
      expect(generated).toHaveLength(expected.length);
      expect(generated.map(({ x, y, width, height }) => ({ x, y, width, height }))).toEqual(layout!.pages[0].fields.map((field) => field.rect));
      expect(generated.map(({ fitLines, lineSpacingMode, color }) => ({ fitLines, lineSpacingMode, color }))).toEqual(layout!.pages[0].fields.map(({ fitLines, lineSpacingMode, color }) => ({ fitLines, lineSpacingMode, color })));
    });
  });
});
