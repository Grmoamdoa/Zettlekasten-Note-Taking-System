import { describe, expect, it } from "vitest";
import { starterWorkspace } from "../app/starter-workspace";
import { createEmptyPage, expandNotebookTemplatePages } from "../app/workspace-model";
import {
  applyTemplateLayout, builtInTemplateGuides, createTemplateField, detachOrRemoveMissingLayoutFields, fieldsForPage,
  fitTemplateFieldTypography, instantiateLayoutsForNewPage, layoutHasSourcePage, layoutSynchronizationConflicts, saveTemplateLayout,
  previewTemplateLayoutApplication, templateFieldTypographyFits, upgradeAutomaticFieldTypography, validateTemplateLayout,
} from "../app/template-layout-model";
import { alignGeometry, distributeGeometry, equalizeGeometry, repeatGeometry } from "../app/multi-selection";
import { objectSnapGuides, pageSnapGuides, resolveResizeSnap, resolveSnap, screenPixelsToPageUnits } from "../app/snap-engine";
import { analyzeRasterPixels, canonicalRectToSource, formFieldSuggestion, sourceRectToCanonical, suggestRasterFields, vectorRuleSuggestions } from "../app/template-analysis";
import { renderedFirstLineBaselineOffset, TEXT_BLOCK_CHROME } from "../app/baseline-metrics";

const ruledLayout = () => ({
  name: "Ruled writing", target: { kind: "built-in" as const, template: "ruled" as const }, instantiateOnNewPage: true,
  pages: [{ sourcePage: "all" as const, guides: builtInTemplateGuides("ruled"), fields: [createTemplateField({ id: "field-name", name: "Name", rect: { x: 90, y: 128, width: 280, height: 40 }, multiline: false })] }],
});

describe("template layout model", () => {
  it("fits short single-line fields inside the real nested editor chrome", () => {
    const fitted = fitTemplateFieldTypography({ x: 0, y: 0, width: 240, height: 34 }, false);
    expect(fitted).toMatchObject({ lineHeight: 1.2, padding: { top: 2, bottom: 2 }, fits: true });
    expect(fitted.fontSize).toBeGreaterThanOrEqual(16);
    const field = createTemplateField({ rect: { x: 0, y: 0, width: 240, height: 34 }, multiline: false, origin: "raster", overflow: "shrink" });
    expect(templateFieldTypographyFits(field)).toBe(true);
  });

  it("upgrades only the exact legacy automatic clipping preset", () => {
    const legacy = createTemplateField({
      id: "raster-cell-legacy", rect: { x: 0, y: 0, width: 240, height: 34 }, multiline: false,
      origin: "raster", verticalAlign: "baseline", overflow: "clip", fontSize: 17, lineHeight: 1.6,
      padding: { top: 8, right: 10, bottom: 8, left: 10 },
    });
    const upgraded = upgradeAutomaticFieldTypography(legacy);
    expect(upgraded).toMatchObject({ overflow: "shrink", verticalAlign: "middle", lineHeight: 1.2, padding: { top: 2, bottom: 2 } });
    expect(templateFieldTypographyFits(upgraded)).toBe(true);
    expect(upgradeAutomaticFieldTypography({ ...legacy, fontSize: 15 })).toMatchObject({ fontSize: 15, overflow: "clip" });
  });

  it("validates layouts and applies them idempotently with durable provenance", () => {
    const created = saveTemplateLayout(structuredClone(starterWorkspace), ruledLayout());
    const pageId = created.workspace.notes[0].pages[0].id;
    const first = applyTemplateLayout(created.workspace, created.layout.id, [pageId]);
    const generated = first.workspace.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "field-name")!;
    expect(generated).toMatchObject({ color: "#242424", textAlign: "left", templateField: { layoutId: created.layout.id, layoutVersion: 1, fieldId: "field-name" } });
    const second = applyTemplateLayout(first.workspace, created.layout.id, [pageId]);
    expect(first.report.created).toBe(1);
    expect(second.report.created).toBe(0);
    expect(second.workspace.notes[0].pages[0].blocks.filter((block) => block.templateField?.fieldId === "field-name")).toHaveLength(1);
    expect(validateTemplateLayout({ ...created.layout, pages: [{ sourcePage: 0, fields: [], guides: [] }] }).valid).toBe(false);
  });

  it("previews the exact report for current, selected, and all matching scopes without mutating inputs", () => {
    const workspace = structuredClone(starterWorkspace);
    const secondMatchingPage = createEmptyPage("Second ruled page", "ruled");
    secondMatchingPage.id = "systems-ruled-2";
    secondMatchingPage.blocks = [];
    const nonMatchingPage = createEmptyPage("Non-matching page", "dots");
    nonMatchingPage.id = "systems-dots-1";
    nonMatchingPage.blocks = [];
    workspace.notes[0].pages = [workspace.notes[0].pages[0], secondMatchingPage, nonMatchingPage];
    const saved = saveTemplateLayout(workspace, ruledLayout());
    const matchingPageIds = saved.workspace.notes[0].pages.filter((page) => page.template === "ruled").map((page) => page.id);
    const scopes: Array<readonly string[] | undefined> = [[matchingPageIds[0]], matchingPageIds, undefined];

    for (const pageIds of scopes) {
      const before = structuredClone(saved.workspace);
      const idsBefore = pageIds ? [...pageIds] : pageIds;
      const preview = previewTemplateLayoutApplication(saved.workspace, saved.layout.id, pageIds);
      const applied = applyTemplateLayout(structuredClone(saved.workspace), saved.layout.id, pageIds);
      expect(preview).toEqual(applied.report);
      expect(saved.workspace).toEqual(before);
      expect(pageIds).toEqual(idsBefore);
    }
  });

  it("keeps authored and customized instances in preview parity with application", () => {
    const workspace = structuredClone(starterWorkspace);
    const secondMatchingPage = createEmptyPage("Second ruled page", "ruled");
    secondMatchingPage.id = "systems-ruled-2";
    secondMatchingPage.blocks = [];
    const thirdMatchingPage = createEmptyPage("Third ruled page", "ruled");
    thirdMatchingPage.id = "systems-ruled-3";
    thirdMatchingPage.blocks = [];
    workspace.notes[0].pages = [workspace.notes[0].pages[0], secondMatchingPage, thirdMatchingPage];
    const saved = saveTemplateLayout(workspace, ruledLayout());
    const pageIds = saved.workspace.notes[0].pages.map((page) => page.id);
    const firstApplication = applyTemplateLayout(saved.workspace, saved.layout.id, pageIds);
    const prepared = structuredClone(firstApplication.workspace);
    const authored = prepared.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "field-name")!;
    authored.html = "<div>Authored answer</div>";
    const customized = prepared.notes[0].pages[1].blocks.find((block) => block.templateField?.fieldId === "field-name")!;
    customized.x += 10;
    const revised = saveTemplateLayout(prepared, {
      ...saved.layout,
      pages: [{ ...saved.layout.pages[0], fields: [{ ...saved.layout.pages[0].fields[0], rect: { x: 130, y: 170, width: 340, height: 52 } }] }],
    });
    const before = structuredClone(revised.workspace);
    const preview = previewTemplateLayoutApplication(revised.workspace, revised.layout.id, pageIds);
    const applied = applyTemplateLayout(structuredClone(revised.workspace), revised.layout.id, pageIds);
    expect(preview).toEqual(applied.report);
    expect(preview).toMatchObject({ created: 0, synchronized: 1, preserved: 2, skipped: 0, pageIds });
    expect(revised.workspace).toEqual(before);
  });

  it("preserves authored and customized instances while synchronizing untouched fields", () => {
    const saved = saveTemplateLayout(structuredClone(starterWorkspace), ruledLayout());
    const pageId = saved.workspace.notes[0].pages[0].id;
    const applied = applyTemplateLayout(saved.workspace, saved.layout.id, [pageId]).workspace;
    const authored = structuredClone(applied);
    const initialBlock = authored.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "field-name")!;
    initialBlock.html = "<div>Authored answer</div>";
    const edited = saveTemplateLayout(authored, { ...saved.layout, pages: [{ ...saved.layout.pages[0], fields: [{ ...saved.layout.pages[0].fields[0], rect: { x: 130, y: 170, width: 340, height: 52 } }] }] });
    const reapplied = applyTemplateLayout(edited.workspace, edited.layout.id, [pageId]);
    const preserved = reapplied.workspace.notes[0].pages[0].blocks.find((block) => block.id === initialBlock.id)!;
    expect(reapplied.report.preserved).toBe(1);
    expect(preserved).toMatchObject({ html: "<div>Authored answer</div>", x: 90, y: 128 });

    const customized = structuredClone(applied);
    customized.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "field-name")!.x = 111;
    const revised = saveTemplateLayout(customized, { ...saved.layout, pages: [{ ...saved.layout.pages[0], fields: [{ ...saved.layout.pages[0].fields[0], rect: { x: 130, y: 170, width: 340, height: 52 } }] }] });
    const conflicts = layoutSynchronizationConflicts(revised.workspace, revised.layout);
    expect(conflicts).toEqual(expect.arrayContaining([expect.objectContaining({ reason: "customized" })]));
    expect(applyTemplateLayout(revised.workspace, revised.layout.id, [pageId]).workspace.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "field-name")?.x).toBe(111);
  });

  it("maps imported PDF source pages and instantiates only configured matching new pages", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.notebookTemplates.push({ id: "template-pdf", assetId: "asset", fileId: "file", name: "form.pdf", mime: "application/pdf", pageCount: 2, createdAt: "2026-07-14T00:00:00.000Z" });
    const first = workspace.notes[0].pages[0];
    const second = createEmptyPage("Page 2");
    Object.assign(first, { template: "plain" as const, notebookTemplateId: "template-pdf", backgroundAssetId: "asset", backgroundMime: "application/pdf", backgroundPageNumber: 1 });
    Object.assign(second, { template: "plain" as const, notebookTemplateId: "template-pdf", backgroundAssetId: "asset", backgroundMime: "application/pdf", backgroundPageNumber: 2, blocks: [] });
    workspace.notes[0].pages = [first, second];
    const saved = saveTemplateLayout(workspace, {
      name: "Two-page PDF", target: { kind: "notebook-template", templateId: "template-pdf" }, instantiateOnNewPage: true,
      pages: [
        { sourcePage: 1, guides: [], fields: [createTemplateField({ id: "first", name: "First", rect: { x: 100, y: 100, width: 200, height: 44 } })] },
        { sourcePage: 2, guides: [], fields: [createTemplateField({ id: "second", name: "Second", rect: { x: 100, y: 200, width: 200, height: 44 } })] },
      ],
    });
    const applied = applyTemplateLayout(saved.workspace, saved.layout.id, [first.id, second.id]);
    expect(applied.workspace.notes[0].pages[0].blocks.some((block) => block.templateField?.fieldId === "first")).toBe(true);
    expect(applied.workspace.notes[0].pages[1].blocks.some((block) => block.templateField?.fieldId === "second")).toBe(true);
    expect(fieldsForPage(saved.layout, second).map(({ field }) => field.id)).toEqual(["second"]);
    expect(layoutHasSourcePage(saved.layout, first)).toBe(true);
    expect(layoutHasSourcePage(saved.layout, second)).toBe(true);
    const unrelatedSourcePage = { ...second, id: "pdf-page-3", backgroundPageNumber: 3, blocks: [] };
    expect(layoutHasSourcePage(saved.layout, unrelatedSourcePage)).toBe(false);
    const withUnrelatedPage = { ...saved.workspace, notes: saved.workspace.notes.map((note, index) => index === 0 ? { ...note, pages: [...note.pages, unrelatedSourcePage] } : note) };
    expect(applyTemplateLayout(withUnrelatedPage, saved.layout.id).report.pageIds).toEqual([first.id, second.id]);
    const fresh = instantiateLayoutsForNewPage(applied.workspace, { ...second, id: "new-page", blocks: [] });
    expect(fresh.blocks.map((block) => block.templateField?.fieldId)).toEqual(["second"]);
  });

  it("applies an adapted all-pages layout to discovered PDF pages even when its source opted out", () => {
    const workspace = structuredClone(starterWorkspace);
    const first = workspace.notes[0].pages[0];
    Object.assign(first, { template: "plain" as const, notebookTemplateId: "provisional-pdf", backgroundAssetId: "asset", backgroundMime: "application/pdf", backgroundPageNumber: 1, blocks: [], strokes: [], regions: [], attachments: [] });
    workspace.notebookTemplates.push({ id: "provisional-pdf", assetId: "asset", fileId: "file", name: "provisional.pdf", mime: "application/pdf", pageCount: 1, createdAt: "2026-07-14T00:00:00.000Z" });
    const source = {
      name: "Source single page", target: { kind: "built-in" as const, template: "plain" as const }, instantiateOnNewPage: false,
      pages: [
        { sourcePage: 1, guides: [], fields: [createTemplateField({ id: "p1", name: "Page one", rect: { x: 90, y: 90, width: 240, height: 42 } })] },
        { sourcePage: 2, guides: [], fields: [createTemplateField({ id: "p2", name: "Page two", rect: { x: 90, y: 180, width: 240, height: 42 } })] },
      ],
    };
    const adapted = saveTemplateLayout(workspace, { ...source, name: "Source single page — provisional.pdf", target: { kind: "notebook-template", templateId: "provisional-pdf" }, instantiateOnNewPage: true });
    const firstApplied = applyTemplateLayout(adapted.workspace, adapted.layout.id, [first.id]).workspace;
    const expanded = expandNotebookTemplatePages(firstApplied.notes[0], { ...firstApplied.notebookTemplates.find((template) => template.id === "provisional-pdf")!, pageCount: 3 }, first.id);
    const expandedWorkspace = { ...firstApplied, notes: [{ ...expanded.note }, ...firstApplied.notes.slice(1)], notebookTemplates: firstApplied.notebookTemplates.map((template) => template.id === "provisional-pdf" ? { ...template, pageCount: 3 } : template) };
    const applied = applyTemplateLayout(expandedWorkspace, adapted.layout.id, expanded.addedPageIds).workspace;
    const pages = applied.notes[0].pages;
    expect(pages[0].blocks.map((block) => block.templateField?.fieldId)).toEqual(["p1"]);
    expect(pages[1].blocks.map((block) => block.templateField?.fieldId)).toEqual(["p2"]);
    expect(pages[2].blocks).toHaveLength(0);
    expect(pages.slice(1, 3).flatMap((page) => page.blocks).every((block) => !!block.templateField)).toBe(true);
  });

  it("detaches protected missing fields and removes only explicitly confirmed empty instances", () => {
    const saved = saveTemplateLayout(structuredClone(starterWorkspace), ruledLayout());
    const pageId = saved.workspace.notes[0].pages[0].id;
    const applied = applyTemplateLayout(saved.workspace, saved.layout.id, [pageId]).workspace;
    const id = applied.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "field-name")!.id;
    applied.notes[0].pages[0].blocks.find((block) => block.id === id)!.html = "<div>Keep this</div>";
    const detached = detachOrRemoveMissingLayoutFields(applied, saved.layout.id, ["field-name"], true);
    expect(detached.notes[0].pages[0].blocks.find((block) => block.id === id)).toMatchObject({ html: "<div>Keep this</div>" });
    expect(detached.notes[0].pages[0].blocks.find((block) => block.id === id)).not.toHaveProperty("templateField");
    const empty = applyTemplateLayout(saved.workspace, saved.layout.id, [pageId]).workspace;
    expect(detachOrRemoveMissingLayoutFields(empty, saved.layout.id, ["field-name"], true).notes[0].pages[0].blocks.some((block) => block.templateField?.fieldId === "field-name")).toBe(false);
  });
});

describe("precision geometry", () => {
  it("keeps snap thresholds screen-constant and resolves baseline ties deterministically", () => {
    expect(screenPixelsToPageUnits(8, .5)).toBe(16);
    expect(screenPixelsToPageUnits(8, 2)).toBe(4);
    const result = resolveSnap({ x: 47, y: 105, width: 100, height: 30, rotation: 0 }, [...pageSnapGuides(), { id: "baseline-a", axis: "baseline", position: 120, kind: "template", priority: 0 }], { zoom: .5, baselineOffset: 15 });
    expect(result.rect).toMatchObject({ x: 48, y: 105 });
    expect(result.guides.map((guide) => guide.id)).toContain("baseline-a");
  });

  it("keeps the opposite resize anchor fixed while snapping the dragged edges", () => {
    const original = { x: 100, y: 120, width: 196, height: 116, rotation: 0 };
    const resized = resolveResizeSnap(original, [{ id: "right", axis: "x", position: 300, kind: "template" }, { id: "bottom", axis: "y", position: 240, kind: "template" }], { zoom: 1 });
    expect(resized.rect).toMatchObject({ x: 100, y: 120, width: 200, height: 120 });
    expect(resized.guides.map((guide) => guide.id)).toEqual(["right", "bottom"]);
  });

  it("accounts for the shared rendered text-block chrome in baseline snapping", () => {
    const offset = renderedFirstLineBaselineOffset({ fontFamily: "Inter", fontSize: 20, lineHeight: 1.5, paddingTop: 9 });
    expect(offset).toBeGreaterThanOrEqual(TEXT_BLOCK_CHROME.borderTop + TEXT_BLOCK_CHROME.paddingTop + 9);
  });

  it("reuses a pre-indexed many-field guide set within the 16ms move budget", () => {
    const candidates = objectSnapGuides(Array.from({ length: 420 }, (_, index) => ({ id: `field-${index}`, x: (index % 21) * 36, y: Math.floor(index / 21) * 42, width: 120, height: 32, rotation: 0 })));
    const started = performance.now();
    for (let step = 0; step < 120; step += 1) resolveSnap({ x: 100 + step, y: 200 + step, width: 180, height: 50, rotation: 0 }, candidates, { zoom: .78, baselineOffset: 24 });
    expect((performance.now() - started) / 120).toBeLessThan(16);
  });

  it("aligns, distributes, equalizes, and repeats with stable geometry", () => {
    const items = [{ id: "a", x: 10, y: 10, width: 20, height: 10, rotation: 0 }, { id: "b", x: 60, y: 30, width: 30, height: 15, rotation: 0 }, { id: "c", x: 130, y: 50, width: 20, height: 20, rotation: 0 }];
    expect(alignGeometry(items, "left").map((item) => item.x)).toEqual([10, 10, 10]);
    expect(distributeGeometry(items, "horizontal").map((item) => item.x)).toEqual([10, 65, 130]);
    expect(equalizeGeometry(items, "height").map((item) => item.height)).toEqual([20, 20, 20]);
    expect(repeatGeometry(items[0], { count: 2, axis: "vertical", gap: 5, id: (index) => `copy-${index}` }).map((item) => item.y)).toEqual([25, 40]);
  });
});

describe("local analysis transforms", () => {
  it("uses the rendered PNG/PDF transform and does not promote decorative borders", () => {
    const source = { width: 1000, height: 2000 };
    expect(canonicalRectToSource(sourceRectToCanonical({ x: 100, y: 250, width: 300, height: 80 }, source), source)).toEqual({ x: 100, y: 250, width: 300, height: 80 });
    expect(formFieldSuggestion({ source, rect: [100, 1400, 700, 1500], name: "Name" }).field.rect).toMatchObject({ x: 82, y: 265, width: 492, height: 53 });
    expect(vectorRuleSuggestions({ source, rules: [{ x: 200, y: 500, width: 600, height: 2 }], labels: [{ text: "Name:", x: 100, y: 501 }] })[0].selected).toBe(true);
    const pixels = { width: 120, height: 100, data: new Uint8ClampedArray(120 * 100 * 4).fill(255) };
    for (let x = 20; x < 100; x += 1) { const offset = (50 * 120 + x) * 4; pixels.data[offset] = pixels.data[offset + 1] = pixels.data[offset + 2] = 0; }
    expect(suggestRasterFields(pixels).map((suggestion) => suggestion.field.rect.y)).toHaveLength(1);
  });

  it("pairs a multi-row raster grid into adjacent cells and emits edge guides", () => {
    const width = 160; const height = 130;
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    const ink = (x: number, y: number) => { const offset = (y * width + x) * 4; data[offset] = data[offset + 1] = data[offset + 2] = 0; };
    [25, 65, 105].forEach((y) => { for (let x = 30; x <= 130; x += 1) ink(x, y); });
    [30, 130].forEach((x) => { for (let y = 25; y <= 105; y += 1) ink(x, y); });
    const result = analyzeRasterPixels({ width, height, data });
    expect(result.suggestions.filter((suggestion) => suggestion.reasons.includes("Detected rectangular writing cell"))).toHaveLength(2);
    expect(result.guides.filter((guide) => guide.axis === "x")).toHaveLength(2);
    expect(result.guides.filter((guide) => guide.axis === "y")).toHaveLength(3);
  });
});
