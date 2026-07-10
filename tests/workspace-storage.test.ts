// @vitest-environment node
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { starterWorkspace } from "../app/starter-workspace";
import { isWorkspaceDocument, WORKSPACE_SCHEMA_VERSION } from "../app/workspace-model";
import { createWorkspaceStorage } from "../app/workspace-storage";

const makeStorage = (name: string) => createWorkspaceStorage({
  schemaVersion: WORKSPACE_SCHEMA_VERSION,
  databaseName: name,
  validate: isWorkspaceDocument,
});

describe("workspace storage", () => {
  it("persists workspace data and attachment blobs separately", async () => {
    const store = makeStorage(`lattice-test-${crypto.randomUUID()}`);
    await store.saveWorkspace(starterWorkspace);
    await store.putAttachment({ id: "asset-1", blob: new Blob(["pdf bytes"], { type: "application/pdf" }), name: "source.pdf" });
    const loaded = await store.loadWorkspace(starterWorkspace);
    const attachment = await store.getAttachment("asset-1");
    expect(loaded.source).toBe("indexeddb");
    expect(loaded.workspace.id).toBe(starterWorkspace.id);
    expect(await attachment?.blob.text()).toBe("pdf bytes");
    store.close();
  });

  it("round-trips a portable workspace without changing IDs", async () => {
    const source = makeStorage(`lattice-source-${crypto.randomUUID()}`);
    await source.saveWorkspace(starterWorkspace);
    await source.putAttachment({ id: "asset-roundtrip", blob: new Blob(["image"], { type: "image/png" }), name: "image.png" });
    const portable = await source.exportPortable({ workspace: starterWorkspace });

    const destination = makeStorage(`lattice-destination-${crypto.randomUUID()}`);
    const imported = await destination.importPortable(portable);
    expect(imported.workspace.notes[0].pages[0].blocks[0].id).toBe("block-1");
    expect(await (await destination.getAttachment("asset-roundtrip"))?.blob.text()).toBe("image");
    source.close(); destination.close();
  });

  it("rejects invalid portable files without replacing the saved workspace", async () => {
    const store = makeStorage(`lattice-invalid-${crypto.randomUUID()}`);
    await store.saveWorkspace(starterWorkspace);
    await expect(store.importPortable(new Blob(["not-json"]))).rejects.toThrow();
    expect((await store.loadWorkspace(starterWorkspace)).workspace.id).toBe(starterWorkspace.id);
    store.close();
  });
});
