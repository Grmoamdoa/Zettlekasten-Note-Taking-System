import { webLinkLabel } from "./workspace-model";
import type { LinkRecord, ObjectKind, ObjectRef, WorkspaceDocument } from "./workspace-model";

/** The graph-ready, first-class item types the References view can render. */
export type ReferencesGraphNodeKind = ObjectKind | "broken";

export type ReferencesGraphNode = {
  /** Stable, type-prefixed ID such as `note:systems-note` or `broken:text:old-block`. */
  id: string;
  kind: ReferencesGraphNodeKind;
  /** Alias kept explicit for renderers that distinguish display kind from node state. */
  semanticKind: ReferencesGraphNodeKind;
  /** A stable destination suitable for opening this node from the References UI. */
  ref: ObjectRef;
  /** Original endpoint kind for an unresolved item. */
  missingKind?: ObjectKind;
  sourceId: string;
  label: string;
  broken: boolean;
  external: boolean;
  incomingDegree: number;
  outgoingDegree: number;
  totalDegree: number;
  brokenLinkCount: number;
  /** Logarithmic, clamped 0–1 signal for visual hub sizing. */
  hubWeight: number;
  componentId: string;
};

export type ReferencesGraphEdge = {
  /** Stable directed aggregation key. */
  id: string;
  sourceId: string;
  targetId: string;
  linkIds: string[];
  links: LinkRecord[];
  sourceRefs: ObjectRef[];
  targetRefs: ObjectRef[];
  activeLinkIds: string[];
  brokenLinkIds: string[];
  linkCount: number;
  /** Readable summaries from the grouped saved links, in deterministic link order. */
  label: string;
  context: string;
  labels: string[];
  contexts: string[];
  brokenLinkCount: number;
  activeLinkCount: number;
  /** UI-friendly aliases for total active/broken saved links. */
  count: number;
  validCount: number;
  brokenCount: number;
  broken: boolean;
};

export type ReferencesGraphComponent = {
  /** The lexically first node ID in this connected component. */
  id: string;
  nodeIds: string[];
  edgeIds: string[];
  linkCount: number;
  brokenLinkCount: number;
};

export type ReferencesGraph = {
  nodes: ReferencesGraphNode[];
  edges: ReferencesGraphEdge[];
  components: ReferencesGraphComponent[];
  linkCount: number;
  brokenLinkCount: number;
};

type Endpoint = Pick<ReferencesGraphNode, "id" | "kind" | "semanticKind" | "ref" | "sourceId" | "label" | "broken" | "external" | "missingKind">;
type OwnedEndpoint = { noteId: string };

const compareText = (left: string, right: string) => left.localeCompare(right);
const compareLink = (left: LinkRecord, right: LinkRecord) =>
  compareText(left.createdAt, right.createdAt) || compareText(left.id, right.id);
const refKey = (ref: Pick<ObjectRef, "kind" | "id">) => `${ref.kind}:${ref.id}`;
const nodeId = (kind: ObjectKind, id: string) => `${kind}:${id}`;
const missingId = (kind: ObjectKind, id: string) => `broken:${kind}:${id || "unknown"}`;
const summary = (values: string[]) => [...new Set(values.filter(Boolean))].join(" · ");

/** A visually useful growth curve: degree 1 starts visible and degree 8 reaches full hub weight. */
export const referencesHubWeight = (degree: number) =>
  Math.max(0, Math.min(1, Math.log2(Math.max(0, degree) + 1) / 3));

/**
 * Projects durable workspace connections into a deterministic directed graph.
 * Page- and object-level endpoints resolve to their owning note, while folders,
 * standalone files, workspace and web refs remain first-class nodes.
 */
export function buildReferencesGraph(workspace: WorkspaceDocument): ReferencesGraph {
  const known = new Map<string, Endpoint>();
  const owners = new Map<string, OwnedEndpoint>();
  const noteIds = new Set(workspace.notes.map((note) => note.id));
  const registerOwner = (kind: ObjectKind, id: string, noteId: string) => owners.set(`${kind}:${id}`, { noteId });
  const registerNode = (kind: ObjectKind, id: string, label: string) => {
    const endpoint = { id: nodeId(kind, id), kind, semanticKind: kind, ref: { kind, id }, sourceId: id, label, broken: false, external: kind === "web" } as Endpoint;
    known.set(refKey({ kind, id }), endpoint);
    return endpoint;
  };

  workspace.notes.forEach((note) => {
    registerNode("note", note.id, note.title);
    registerOwner("note", note.id, note.id);
    note.pages.forEach((page) => {
      registerOwner("page", page.id, note.id);
      page.blocks.forEach((block) => registerOwner(block.type, block.id, note.id));
      page.strokes.forEach((stroke) => registerOwner("stroke", stroke.id, note.id));
      page.regions.forEach((region) => registerOwner("region", region.id, note.id));
      page.attachments.forEach((attachment) => registerOwner(attachment.mime === "application/pdf" ? "pdf" : "image", attachment.id, note.id));
    });
  });
  workspace.folders.forEach((folder) => registerNode("folder", folder.id, folder.name));
  workspace.files.forEach((file) => {
    if (file.noteId && noteIds.has(file.noteId)) registerOwner("file", file.id, file.noteId);
    else registerNode("file", file.id, file.name);
  });
  registerNode("workspace", workspace.id, workspace.title);

  const resolve = (ref: ObjectRef): Endpoint => {
    if (ref.noteId && noteIds.has(ref.noteId)) return known.get(`note:${ref.noteId}`)!;
    const owner = owners.get(refKey(ref));
    if (owner) return known.get(`note:${owner.noteId}`)!;
    const direct = known.get(refKey(ref));
    if (direct) return direct;
    if (ref.kind === "web") return { id: nodeId("web", ref.id), kind: "web", semanticKind: "web", ref, sourceId: ref.id, label: webLinkLabel(ref.id), broken: false, external: true };
    return {
      id: missingId(ref.kind, ref.id), kind: "broken", semanticKind: "broken", missingKind: ref.kind, ref,
      sourceId: ref.id, label: `Missing ${ref.kind}${ref.id ? ` · ${ref.id}` : ""}`, broken: true, external: false,
    };
  };

  const nodeMap = new Map<string, ReferencesGraphNode>();
  const ensureNode = (endpoint: Endpoint) => {
    const existing = nodeMap.get(endpoint.id);
    if (existing) return existing;
    const created: ReferencesGraphNode = {
      ...endpoint, incomingDegree: 0, outgoingDegree: 0, totalDegree: 0, brokenLinkCount: 0, hubWeight: 0, componentId: "",
    };
    nodeMap.set(created.id, created);
    return created;
  };
  const edgeMap = new Map<string, ReferencesGraphEdge>();
  [...workspace.links].sort(compareLink).forEach((link) => {
    const source = resolve(link.source);
    const target = resolve(link.target);
    const sourceNode = ensureNode(source);
    const targetNode = ensureNode(target);
    const isBroken = Boolean(link.broken || source.broken || target.broken);
    const id = `${source.id}→${target.id}`;
    let edge = edgeMap.get(id);
    if (!edge) {
      edge = { id, sourceId: source.id, targetId: target.id, linkIds: [], links: [], sourceRefs: [], targetRefs: [], activeLinkIds: [], brokenLinkIds: [], linkCount: 0, label: "", context: "", labels: [], contexts: [], brokenLinkCount: 0, activeLinkCount: 0, count: 0, validCount: 0, brokenCount: 0, broken: false };
      edgeMap.set(id, edge);
    }
    edge.linkIds.push(link.id);
    edge.links.push(link);
    edge.sourceRefs.push(link.source);
    edge.targetRefs.push(link.target);
    edge.labels.push(link.label);
    edge.contexts.push(link.context);
    edge.label = summary(edge.labels);
    edge.context = summary(edge.contexts);
    edge.linkCount += 1;
    edge.count += 1;
    if (isBroken) { edge.brokenLinkCount += 1; edge.brokenCount += 1; edge.brokenLinkIds.push(link.id); }
    else { edge.activeLinkCount += 1; edge.validCount += 1; edge.activeLinkIds.push(link.id); }
    edge.broken = edge.brokenLinkCount > 0;
    sourceNode.outgoingDegree += 1;
    targetNode.incomingDegree += 1;
    if (isBroken) {
      sourceNode.brokenLinkCount += 1;
      targetNode.brokenLinkCount += 1;
    }
  });

  const nodes = [...nodeMap.values()].sort((left, right) => compareText(left.id, right.id)).map((node) => ({
    ...node,
    totalDegree: node.incomingDegree + node.outgoingDegree,
    hubWeight: referencesHubWeight(node.incomingDegree + node.outgoingDegree),
  }));
  const edges = [...edgeMap.values()].sort((left, right) => compareText(left.sourceId, right.sourceId) || compareText(left.targetId, right.targetId));
  const components = graphComponents(nodes, edges);
  const componentByNode = new Map(components.flatMap((component) => component.nodeIds.map((id) => [id, component.id])));
  nodes.forEach((node) => { node.componentId = componentByNode.get(node.id)!; });
  return {
    nodes, edges, components, linkCount: workspace.links.length,
    brokenLinkCount: edges.reduce((count, edge) => count + edge.brokenLinkCount, 0),
  };
}

const graphComponents = (nodes: ReferencesGraphNode[], edges: ReferencesGraphEdge[]): ReferencesGraphComponent[] => {
  const neighbours = new Map(nodes.map((node) => [node.id, new Set<string>()]));
  const edgeIdsByNode = new Map(nodes.map((node) => [node.id, new Set<string>()]));
  edges.forEach((edge) => {
    neighbours.get(edge.sourceId)?.add(edge.targetId);
    neighbours.get(edge.targetId)?.add(edge.sourceId);
    edgeIdsByNode.get(edge.sourceId)?.add(edge.id);
    edgeIdsByNode.get(edge.targetId)?.add(edge.id);
  });
  const seen = new Set<string>();
  const edgeById = new Map(edges.map((edge) => [edge.id, edge]));
  const components: ReferencesGraphComponent[] = [];
  nodes.forEach((node) => {
    if (seen.has(node.id)) return;
    const pending = [node.id];
    const componentNodes: string[] = [];
    const componentEdges = new Set<string>();
    seen.add(node.id);
    while (pending.length) {
      const current = pending.pop()!;
      componentNodes.push(current);
      edgeIdsByNode.get(current)?.forEach((edgeId) => componentEdges.add(edgeId));
      [...(neighbours.get(current) ?? [])].sort(compareText).forEach((neighbour) => {
        if (!seen.has(neighbour)) { seen.add(neighbour); pending.push(neighbour); }
      });
    }
    componentNodes.sort(compareText);
    const edgeIds = [...componentEdges].sort(compareText);
    const componentEdgeRecords = edgeIds.map((id) => edgeById.get(id)!);
    components.push({
      id: componentNodes[0], nodeIds: componentNodes, edgeIds,
      linkCount: componentEdgeRecords.reduce((count, edge) => count + edge.linkCount, 0),
      brokenLinkCount: componentEdgeRecords.reduce((count, edge) => count + edge.brokenLinkCount, 0),
    });
  });
  return components.sort((left, right) => compareText(left.id, right.id));
};
