import { describe, expect, it } from "vitest";
import { starterWorkspace } from "../app/starter-workspace";
import { buildReferencesGraph, referencesHubWeight } from "../app/references-graph";
import type { LinkRecord, WorkspaceDocument } from "../app/workspace-model";

const graphWorkspace = (links: LinkRecord[]): WorkspaceDocument => ({ ...structuredClone(starterWorkspace), links });
const link = (id: string, source: LinkRecord["source"], target: LinkRecord["target"], broken = false): LinkRecord => ({
  id, source, target, label: `Label ${id}`, context: `Context ${id}`, createdAt: `2026-07-01T00:00:0${id.at(-1) ?? "0"}.000Z`, ...(broken ? { broken: true } : {}),
});

describe("references graph", () => {
  it("rolls page and object endpoints up to their owning notes and groups directed parallel links", () => {
    const workspace = graphWorkspace([
      link("link-2", { kind: "page", id: "systems-1" }, { kind: "text", id: "source-block-2" }),
      link("link-1", { kind: "text", id: "block-1" }, { kind: "note", id: "source-note" }),
      link("link-3", { kind: "shape", id: "shape-1" }, { kind: "note", id: "source-note" }),
      link("link-4", { kind: "stroke", id: "stroke-1" }, { kind: "note", id: "source-note" }),
      link("link-5", { kind: "region", id: "region-1" }, { kind: "note", id: "source-note" }),
      link("link-6", { kind: "image", id: "image-1" }, { kind: "note", id: "source-note" }),
      link("link-7", { kind: "pdf", id: "pdf-1" }, { kind: "note", id: "source-note" }),
    ]);
    const page = workspace.notes.find((note) => note.id === "systems-note")!.pages[0];
    page.blocks.push({ id: "shape-1", type: "shape", kind: "shape", html: "<div>Shape</div>", x: 0, y: 0, width: 10, height: 10, rotation: 0 });
    page.strokes.push({ id: "stroke-1", color: "#000", size: 2, points: [], rotation: 0 });
    page.regions.push({ id: "region-1", linkId: "link-5", label: "Region", x: 0, y: 0, width: 10, height: 10, rotation: 0 });
    page.attachments.push(
      { id: "image-1", assetId: "asset-image", name: "Image", mime: "image/png", size: 2, x: 0, y: 0, width: 10, height: 10, rotation: 0 },
      { id: "pdf-1", assetId: "asset-pdf", name: "PDF", mime: "application/pdf", size: 2, x: 0, y: 0, width: 10, height: 10, rotation: 0 },
    );
    const graph = buildReferencesGraph(workspace);

    expect(graph.nodes.map((node) => node.id)).toEqual(["note:source-note", "note:systems-note"]);
    expect(graph.nodes.find((node) => node.id === "note:systems-note")).toMatchObject({
      ref: { kind: "note", id: "systems-note" }, outgoingDegree: 7, totalDegree: 7, componentId: "note:source-note",
    });
    expect(graph.edges).toHaveLength(1);
    expect(graph.edges[0]).toMatchObject({
      id: "note:systems-note→note:source-note", linkIds: ["link-1", "link-2", "link-3", "link-4", "link-5", "link-6", "link-7"],
      activeLinkIds: ["link-1", "link-2", "link-3", "link-4", "link-5", "link-6", "link-7"], brokenLinkIds: [],
      labels: ["Label link-1", "Label link-2", "Label link-3", "Label link-4", "Label link-5", "Label link-6", "Label link-7"],
      label: "Label link-1 · Label link-2 · Label link-3 · Label link-4 · Label link-5 · Label link-6 · Label link-7",
      context: "Context link-1 · Context link-2 · Context link-3 · Context link-4 · Context link-5 · Context link-6 · Context link-7",
      count: 7, validCount: 7, brokenCount: 0,
    });
    expect(graph.edges[0].sourceRefs.map((ref) => ref.kind)).toEqual(["text", "page", "shape", "stroke", "region", "image", "pdf"]);
  });

  it("keeps first-class workspace, folder, standalone file and web endpoints navigable", () => {
    const workspace = graphWorkspace([
      link("link-1", { kind: "workspace", id: "workspace-main" }, { kind: "folder", id: "folder-ideas" }),
      link("link-2", { kind: "folder", id: "folder-ideas" }, { kind: "file", id: "standalone-file" }),
      link("link-3", { kind: "file", id: "standalone-file" }, { kind: "web", id: "https://openai.com/research" }),
    ]);
    workspace.files = [{ id: "standalone-file", folderId: "folder-ideas", assetId: "asset", name: "Reading.pdf", mime: "application/pdf", size: 3, updatedAt: "2026-07-01" }];
    const graph = buildReferencesGraph(workspace);

    expect(graph.nodes.find((node) => node.id === "workspace:workspace-main")).toMatchObject({ label: "My workspace", ref: { kind: "workspace", id: "workspace-main" } });
    expect(graph.nodes.find((node) => node.id === "folder:folder-ideas")).toMatchObject({ label: "Ideas", external: false });
    expect(graph.nodes.find((node) => node.id === "file:standalone-file")).toMatchObject({ label: "Reading.pdf" });
    expect(graph.nodes.find((node) => node.id === "web:https://openai.com/research")).toMatchObject({ label: "openai.com/research", external: true });
  });

  it("turns unresolved endpoints into explicit broken nodes and preserves broken saved links", () => {
    const graph = buildReferencesGraph(graphWorkspace([
      link("link-1", { kind: "note", id: "systems-note" }, { kind: "text", id: "deleted-block" }),
      link("link-2", { kind: "note", id: "systems-note" }, { kind: "note", id: "source-note" }, true),
    ]));
    const missing = graph.nodes.find((node) => node.id === "broken:text:deleted-block");

    expect(missing).toMatchObject({ kind: "broken", missingKind: "text", broken: true, ref: { kind: "text", id: "deleted-block" }, incomingDegree: 1, brokenLinkCount: 1 });
    expect(graph.edges.find((edge) => edge.targetId === missing?.id)).toMatchObject({ broken: true, count: 1, validCount: 0, brokenCount: 1, activeLinkIds: [], brokenLinkIds: ["link-1"] });
    expect(graph.brokenLinkCount).toBe(2);
    expect(graph.nodes.find((node) => node.id === "note:source-note")?.brokenLinkCount).toBe(1);
  });

  it("is deterministic and safely measures cycles, self-links, components, and note-owned files", () => {
    const workspace = graphWorkspace([
      link("link-4", { kind: "note", id: "source-note" }, { kind: "note", id: "systems-note" }),
      link("link-1", { kind: "note", id: "systems-note" }, { kind: "note", id: "systems-note" }),
      link("link-3", { kind: "file", id: "owned-file" }, { kind: "folder", id: "folder-ideas" }),
      link("link-2", { kind: "folder", id: "folder-ideas" }, { kind: "file", id: "owned-file" }),
    ]);
    workspace.files = [{ id: "owned-file", folderId: "folder-ideas", assetId: "asset", name: "Owned.pdf", mime: "application/pdf", size: 3, updatedAt: "2026-07-01", noteId: "systems-note" }];
    const first = buildReferencesGraph(workspace);
    const second = buildReferencesGraph({ ...workspace, links: [...workspace.links].reverse() });

    expect(first).toEqual(second);
    expect(first.nodes.find((node) => node.id === "note:systems-note")).toMatchObject({ incomingDegree: 3, outgoingDegree: 2, totalDegree: 5 });
    expect(first.nodes.map((node) => node.id)).not.toContain("file:owned-file");
    expect(first.components).toHaveLength(1);
    expect(first.components[0]).toMatchObject({ nodeIds: ["folder:folder-ideas", "note:source-note", "note:systems-note"], linkCount: 4 });
  });

  it("uses a bounded logarithmic hub weight", () => {
    expect(referencesHubWeight(-1)).toBe(0);
    expect(referencesHubWeight(0)).toBe(0);
    expect(referencesHubWeight(1)).toBeCloseTo(1 / 3);
    expect(referencesHubWeight(8)).toBe(1);
    expect(referencesHubWeight(1_000)).toBe(1);
  });
});
