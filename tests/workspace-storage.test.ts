// @vitest-environment node
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { starterWorkspace } from "../app/starter-workspace";
import { createFreshWorkspace } from "../app/fresh-workspace";
import { isWorkspaceDocument, migrateLegacyWorkspace, migrateWorkspaceV2, migrateWorkspaceV3, WORKSPACE_SCHEMA_VERSION } from "../app/workspace-model";
import { createWorkspaceStorage, LATTICE_GZIP_MIME } from "../app/workspace-storage";
import { applyTemplateLayout, createTemplateField, saveTemplateLayout } from "../app/template-layout-model";

const makeStorage = (name: string) => createWorkspaceStorage({
  schemaVersion: WORKSPACE_SCHEMA_VERSION,
  databaseName: name,
  validate: isWorkspaceDocument,
  migrations: [
    { from: 1, to: WORKSPACE_SCHEMA_VERSION, migrate: migrateLegacyWorkspace },
    { from: 2, to: WORKSPACE_SCHEMA_VERSION, migrate: migrateWorkspaceV2 },
    { from: 3, to: WORKSPACE_SCHEMA_VERSION, migrate: migrateWorkspaceV3 },
  ],
});

describe("workspace storage", () => {
  it("atomically replaces workspace content and clears every attachment", async () => {
    const store = makeStorage(`lattice-reset-${crypto.randomUUID()}`);
    await store.saveWorkspace(starterWorkspace);
    await store.putAttachment({ id: "asset-reset-one", blob: new Blob(["one"], { type: "text/plain" }), name: "one.txt" });
    await store.putAttachment({ id: "asset-reset-two", blob: new Blob(["two"], { type: "text/plain" }), name: "two.txt" });

    const fresh = createFreshWorkspace();
    await store.resetWorkspace(fresh);

    const loaded = await store.loadWorkspace(starterWorkspace);
    expect(loaded).toMatchObject({ source: "indexeddb", workspace: { id: fresh.id, title: "My workspace" } });
    expect(loaded.workspace.folders.map((folder) => folder.systemRole)).toEqual(["new-notes", "imported-material"]);
    expect(loaded.workspace.notes).toHaveLength(1);
    expect(loaded.workspace.notes[0].title).toBe("Untitled note");
    expect(loaded.workspace).toMatchObject({ files: [], notebookTemplates: [], templateLayouts: [], links: [], trash: [] });
    expect(await store.listAttachments()).toEqual([]);
    store.close();
  });

  it("persists workspace data and attachment blobs separately", async () => {
    const store = makeStorage(`lattice-test-${crypto.randomUUID()}`);
    const workspace = structuredClone(starterWorkspace);
    workspace.notes[0].continuousPageScroll = true;
    workspace.notes[0].pages[0].wrapTextAroundImages = true;
    workspace.notes[0].pages[0].blocks[1].fontFamily = "Georgia";
    workspace.notes[0].pages[0].blocks[1].fontSize = 32;
    workspace.notes[0].pages[0].blocks[1].lineHeight = 2.15;
    workspace.notes[0].pages[0].blocks[1].lineSpacingMode = "fit-lines";
    workspace.notes[0].pages[0].blocks[1].fitLines = { firstBaseline: 26, pitch: 29.48, lineCount: 26 };
    workspace.notes[0].pages[0].blocks[1].html = '<div><strong>Bold</strong> <em>italic</em> <u>underlined</u> <span style="background-color:#fff0a8;color:#123456">styled</span></div>';
    workspace.notes[0].pages[1].blocks[1].fontFamily = "Source Serif 4";
    workspace.notes[0].pages[1].blocks[1].fontSize = 20;
    workspace.notes[0].pages[1].blocks[1].lineHeight = 1.3;
    workspace.links[0].target.pdfPage = 37;
    workspace.links.push({ id: "external-link", source: { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" }, target: { kind: "web", id: "https://openai.com/research" }, label: "openai.com/research", context: "External source", createdAt: "2026-07-16T00:00:00.000Z" });
    await store.saveWorkspace(workspace);
    await store.putAttachment({ id: "asset-1", blob: new Blob(["pdf bytes"], { type: "application/pdf" }), name: "source.pdf" });
    const loaded = await store.loadWorkspace(starterWorkspace);
    const attachment = await store.getAttachment("asset-1");
    expect(loaded.source).toBe("indexeddb");
    expect(loaded.workspace.id).toBe(starterWorkspace.id);
    expect(loaded.workspace.notes[0].continuousPageScroll).toBe(true);
    expect(loaded.workspace.notes[0].pages[0].wrapTextAroundImages).toBe(true);
    expect(loaded.workspace.notes[0].pages[0].blocks[1]).toMatchObject({ fontFamily: "Georgia", fontSize: 32, lineHeight: 2.15, lineSpacingMode: "fit-lines", fitLines: { firstBaseline: 26, pitch: 29.48, lineCount: 26 } });
    expect(loaded.workspace.notes[0].pages[1].blocks[1]).toMatchObject({ fontFamily: "Source Serif 4", fontSize: 20, lineHeight: 1.3 });
    expect(loaded.workspace.notes[0].pages[0].blocks[1].html).toContain("background-color:#fff0a8");
    expect(loaded.workspace.links[0].target.pdfPage).toBe(37);
    expect(loaded.workspace.links.find((link) => link.id === "external-link")?.target).toEqual({ kind: "web", id: "https://openai.com/research" });
    expect(await attachment?.blob.text()).toBe("pdf bytes");
    store.close();
  });

  it("round-trips a portable workspace without changing IDs", async () => {
    const source = makeStorage(`lattice-source-${crypto.randomUUID()}`);
    const workspace = structuredClone(starterWorkspace);
    workspace.notes[0].continuousPageScroll = true;
    workspace.notes[0].pages[0].wrapTextAroundImages = true;
    workspace.links.push({ id: "portable-external-link", source: { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" }, target: { kind: "web", id: "https://example.com/guide" }, label: "example.com/guide", context: "Portable external source", createdAt: "2026-07-16T00:00:00.000Z" });
    await source.saveWorkspace(workspace);
    await source.putAttachment({ id: "asset-roundtrip", blob: new Blob(["image"], { type: "image/png" }), name: "image.png" });
    const portable = await source.exportPortable({ workspace });
    expect(portable.type).toBe(LATTICE_GZIP_MIME);
    expect([...new Uint8Array(await portable.slice(0, 2).arrayBuffer())]).toEqual([0x1f, 0x8b]);

    const destination = makeStorage(`lattice-destination-${crypto.randomUUID()}`);
    const imported = await destination.importPortable(portable);
    expect(imported.workspace.notes[0].pages[0].blocks[0].id).toBe("block-1");
    expect(imported.workspace.notes[0].continuousPageScroll).toBe(true);
    expect(imported.workspace.notes[0].pages[0].wrapTextAroundImages).toBe(true);
    expect(imported.workspace.links.find((link) => link.id === "portable-external-link")?.target.id).toBe("https://example.com/guide");
    expect(await (await destination.getAttachment("asset-roundtrip"))?.blob.text()).toBe("image");
    source.close(); destination.close();
  });

  it("continues to import legacy uncompressed JSON workspaces", async () => {
    const source = makeStorage(`lattice-json-source-${crypto.randomUUID()}`);
    const portableJson = await source.serializePortable({ workspace: starterWorkspace, pretty: false });
    const destination = makeStorage(`lattice-json-destination-${crypto.randomUUID()}`);

    const imported = await destination.importPortable(new Blob([portableJson], { type: "application/x-lattice+json" }));

    expect(imported.workspace.id).toBe(starterWorkspace.id);
    expect(imported.attachmentCount).toBe(0);
    source.close(); destination.close();
  });

  it("keeps the AI workspace example importable", async () => {
    const sample = readFileSync(
      new URL("../examples/ai-workspace-kit/sample-ai-generated-zettelkasten.lattice", import.meta.url),
      "utf8",
    );
    const destination = makeStorage(`lattice-ai-sample-${crypto.randomUUID()}`);

    const imported = await destination.importPortable(sample, { persist: false });

    expect(imported.workspace).toMatchObject({
      schemaVersion: WORKSPACE_SCHEMA_VERSION,
      title: "Sample AI Zettelkasten",
    });
    expect(imported.workspace.notes[0]).toMatchObject({ id: "note-start-here", title: "Start Here" });
    expect(imported.workspace.folders.filter((folder) => folder.systemRole)).toHaveLength(2);
    expect(imported.workspace.links).toHaveLength(6);
    expect(imported.attachmentCount).toBe(0);
    destination.close();
  });

  it("imports the preflighted AI reference and repaired Crypts workspace", async () => {
    const store = makeStorage(`lattice-ai-contract-${crypto.randomUUID()}`);
    const fixtures = [
      "examples/ai-workspace-kit/sample-ai-generated-zettelkasten.lattice",
      "examples/ai-workspace-kit/crypts-of-kelemvor-dm-workspace.lattice",
    ];

    for (const fixture of fixtures) {
      const imported = await store.importPortable(readFileSync(fixture, "utf8"), { persist: false });
      const blocks = imported.workspace.notes.flatMap((note) => note.pages.flatMap((page) => page.blocks));
      expect(blocks.length).toBeGreaterThan(0);
      expect(blocks.every((block) => block.overflow === "shrink" && (block.fontSize ?? 0) >= 12 && (block.lineHeight ?? 0) >= 0.8)).toBe(true);
    }
    store.close();
  });

  it("rejects contracted AI workspaces with implicit layout, unsafe HTML, or out-of-page blocks", async () => {
    const store = makeStorage(`lattice-ai-invalid-${crypto.randomUUID()}`);
    const valid = JSON.parse(readFileSync("examples/ai-workspace-kit/sample-ai-generated-zettelkasten.lattice", "utf8"));

    const implicitLayout = structuredClone(valid);
    delete implicitLayout.workspace.notes[0].pages[0].blocks[0].fontSize;
    await expect(store.importPortable(JSON.stringify(implicitLayout), { persist: false })).rejects.toThrow("fontSize must be explicit");

    const unsafeHtml = structuredClone(valid);
    unsafeHtml.workspace.notes[0].pages[0].blocks[0].html = '<div onmouseover="alert(1)">Unsafe</div>';
    await expect(store.importPortable(JSON.stringify(unsafeHtml), { persist: false })).rejects.toThrow("unsafe markup");

    const safeProtocolWord = structuredClone(valid);
    safeProtocolWord.workspace.notes[0].pages[0].blocks[0].html = "<div>Data: safe campaign prose</div>";
    await expect(store.importPortable(JSON.stringify(safeProtocolWord), { persist: false })).resolves.toBeDefined();

    const outsidePage = structuredClone(valid);
    outsidePage.workspace.notes[0].pages[0].blocks[0].y = 1040;
    outsidePage.workspace.notes[0].pages[0].blocks[0].height = 80;
    await expect(store.importPortable(JSON.stringify(outsidePage), { persist: false })).rejects.toThrow("extends outside");

    const illegiblyDense = structuredClone(valid);
    illegiblyDense.workspace.notes[0].pages[0].blocks[1].html = `<div>${"too much text ".repeat(500)}</div>`;
    await expect(store.importPortable(JSON.stringify(illegiblyDense), { persist: false })).rejects.toThrow("too much text to remain legible");
    store.close();
  });

  it("rejects a portable wrapper whose schema version disagrees with its workspace", async () => {
    const store = makeStorage(`lattice-schema-mismatch-${crypto.randomUUID()}`);
    const portable = JSON.parse(await store.serializePortable({ workspace: starterWorkspace, pretty: false }));
    portable.workspace.schemaVersion = 2;
    await expect(store.importPortable(JSON.stringify(portable), { persist: false })).rejects.toThrow("schema version does not match");
    store.close();
  });

  it("falls back to JSON export when compression is unavailable", async () => {
    const source = makeStorage(`lattice-fallback-source-${crypto.randomUUID()}`);
    vi.stubGlobal("CompressionStream", undefined);
    try {
      const portable = await source.exportPortable({ workspace: starterWorkspace });
      expect(portable.type).toBe("application/x-lattice+json");
      expect(await portable.text()).toContain('"format":"lattice-workspace"');
      expect((await source.importPortable(portable, { persist: false })).workspace.id).toBe(starterWorkspace.id);
    } finally {
      vi.unstubAllGlobals();
      source.close();
    }
  });

  it("reports when a browser cannot decompress a gzip workspace", async () => {
    const source = makeStorage(`lattice-decompression-source-${crypto.randomUUID()}`);
    const portable = await source.exportPortable({ workspace: starterWorkspace });
    vi.stubGlobal("DecompressionStream", undefined);
    try {
      await expect(source.importPortable(portable, { persist: false })).rejects.toThrow(
        "cannot open compressed Lattice workspaces",
      );
    } finally {
      vi.unstubAllGlobals();
      source.close();
    }
  });

  it("recovers base64 transfer overhead for binary-heavy exports", async () => {
    const source = makeStorage(`lattice-size-source-${crypto.randomUUID()}`);
    const bytes = new Uint8Array(128 * 1024);
    let state = 0x12345678;
    for (let index = 0; index < bytes.length; index += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      bytes[index] = state >>> 24;
    }
    await source.putAttachment({
      id: "asset-binary-heavy",
      blob: new Blob([bytes], { type: "application/octet-stream" }),
      name: "binary.dat",
    });

    const uncompressed = await source.serializePortable({ workspace: starterWorkspace, pretty: false });
    const compressed = await source.exportPortable({ workspace: starterWorkspace });

    expect(compressed.size).toBeLessThan(new Blob([uncompressed]).size * 0.82);
    const destination = makeStorage(`lattice-size-destination-${crypto.randomUUID()}`);
    const imported = await destination.importPortable(compressed);
    expect(imported.attachmentCount).toBe(1);
    const restored = await destination.getAttachment("asset-binary-heavy");
    expect(new Uint8Array(await restored!.blob.arrayBuffer())).toEqual(bytes);
    source.close(); destination.close();
  });

  it("round-trips layout definitions and generated-field provenance through the .lattice entry path", async () => {
    const source = makeStorage(`lattice-layout-source-${crypto.randomUUID()}`);
    const saved = saveTemplateLayout(structuredClone(starterWorkspace), {
      name: "Portable ruled layout",
      target: { kind: "built-in", template: "ruled" },
      instantiateOnNewPage: true,
      pages: [{ sourcePage: "all", guides: [{ id: "baseline", axis: "y", position: 192, kind: "baseline" }], fields: [createTemplateField({ id: "portable-field", name: "Portable field", rect: { x: 96, y: 150, width: 310, height: 48 }, fontFamily: "Georgia", fontSize: 19, color: "#2468ac", verticalAlign: "middle", overflow: "clip", padding: { top: 7, right: 9, bottom: 11, left: 13 } })] }],
    });
    const applied = applyTemplateLayout(saved.workspace, saved.layout.id, ["systems-1"]).workspace;
    const original = applied.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "portable-field")!;
    await source.saveWorkspace(applied);
    const portable = await source.exportPortable({ workspace: applied });
    const destination = makeStorage(`lattice-layout-destination-${crypto.randomUUID()}`);
    const imported = await destination.importPortable(portable);
    const layout = imported.workspace.templateLayouts.find((candidate) => candidate.id === saved.layout.id)!;
    const restored = imported.workspace.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "portable-field")!;

    expect(layout).toMatchObject({
      id: saved.layout.id,
      instantiateOnNewPage: true,
      pages: [{ sourcePage: "all", guides: [{ id: "baseline", axis: "y", position: 192 }], fields: [expect.objectContaining({ id: "portable-field", color: "#2468ac", verticalAlign: "middle", overflow: "clip", padding: { top: 7, right: 9, bottom: 11, left: 13 } })] }],
    });
    expect(restored.id).toBe(original.id);
    expect(restored.templateField).toEqual(original.templateField);
    expect(restored).toMatchObject({ fontFamily: "Georgia", fontSize: 19, color: "#2468ac", verticalAlign: "middle", overflow: "clip" });
    source.close(); destination.close();
  });

  it("migrates schema-v2 IndexedDB records and portable imports through their storage entry paths", async () => {
    const name = `lattice-v2-${crypto.randomUUID()}`;
    const store = makeStorage(name);
    await store.saveWorkspace(starterWorkspace);
    const legacy = structuredClone(starterWorkspace) as unknown as { [key: string]: unknown; schemaVersion: number; templateLayouts?: unknown };
    legacy.schemaVersion = 2;
    delete legacy.templateLayouts;
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("workspaces", "readwrite");
      transaction.objectStore("workspaces").put({ key: "active", schemaVersion: 2, updatedAt: new Date().toISOString(), data: legacy });
      transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error);
    });
    database.close();
    const loaded = await store.loadWorkspace(starterWorkspace);
    expect(loaded).toMatchObject({ source: "indexeddb", migrated: true });
    expect(loaded.workspace).toMatchObject({ schemaVersion: WORKSPACE_SCHEMA_VERSION, templateLayouts: [] });

    const portable = JSON.stringify({ format: "lattice-workspace", formatVersion: 1, schemaVersion: 2, exportedAt: new Date().toISOString(), workspace: legacy, attachments: [] });
    const imported = await store.importPortable(portable, { persist: false });
    expect(imported).toMatchObject({ migrated: true, workspace: { schemaVersion: WORKSPACE_SCHEMA_VERSION, templateLayouts: [] } });
    store.close();
  });

  it("rejects invalid portable files without replacing the saved workspace", async () => {
    const store = makeStorage(`lattice-invalid-${crypto.randomUUID()}`);
    await store.saveWorkspace(starterWorkspace);
    await expect(store.importPortable(new Blob(["not-json"]))).rejects.toThrow();
    await expect(store.importPortable(new Blob([new Uint8Array([0x1f, 0x8b, 0x00, 0x01])]))).rejects.toThrow(
      "compressed workspace could not be opened",
    );
    expect((await store.loadWorkspace(starterWorkspace)).workspace.id).toBe(starterWorkspace.id);
    store.close();
  });
});
