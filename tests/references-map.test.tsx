import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ReferencesMap, type ReferencesMapConnection, type ReferencesMapNode } from "../app/references-map";

const nodes: ReferencesMapNode[] = [
  { id: "note:systems", title: "Systems thinking", kind: "note" },
  { id: "note:zettel", title: "Zettelkasten practice", kind: "note" },
  { id: "web:source", title: "A useful source", kind: "web", external: true },
  { id: "missing:old", title: "Removed draft", kind: "missing" },
];
const connections: ReferencesMapConnection[] = [
  { id: "one", sourceId: "note:systems", targetId: "note:zettel", label: "develops" },
  { id: "two", sourceId: "web:source", targetId: "note:systems", label: "reference", external: true },
  { id: "three", sourceId: "note:zettel", targetId: "missing:old", label: "old link", broken: true, linkCount: 1, activeLinkCount: 0, brokenLinkCount: 1, links: [{ id: "link-old", label: "Old draft", context: "Removed target", broken: true }] },
];

describe("ReferencesMap", () => {
  it("selects a node before opening it and exposes a keyboard map list", async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    render(<ReferencesMap nodes={nodes} connections={connections} onOpenNode={open} />);

    expect(screen.getByRole("heading", { name: "Workspace link map" })).toBeInTheDocument();
    const list = screen.getByRole("navigation", { name: "Map items" });
    await user.click(within(list).getByRole("button", { name: /Systems thinking/ }));
    expect(screen.getByRole("heading", { name: "Systems thinking" })).toBeInTheDocument();
    expect(screen.getByText("Incoming (1)")).toBeInTheDocument();
    expect(screen.getByText("Outgoing (1)")).toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(open).toHaveBeenCalledWith(nodes[0]);
  });

  it("filters broken and external links and offers an empty state", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ReferencesMap nodes={nodes} connections={connections} />);
    await user.click(screen.getByRole("checkbox", { name: "Broken links" }));
    await user.click(screen.getByRole("checkbox", { name: "External sources" }));
    expect(screen.getByText(/2 items · 1 links/)).toBeInTheDocument();
    rerender(<ReferencesMap nodes={[]} connections={[]} />);
    expect(screen.getByText("No connections to map yet.")).toBeInTheDocument();
  });

  it("keeps repair and unlink actions available for underlying saved links", async () => {
    const user = userEvent.setup();
    const repair = vi.fn();
    const remove = vi.fn();
    render(<ReferencesMap nodes={nodes} connections={connections} onRepairLink={repair} onRemoveLink={remove} />);

    await user.click(within(screen.getByRole("navigation", { name: "Map items" })).getByRole("button", { name: /Removed draft/ }));
    await user.click(screen.getByRole("button", { name: "Repair" }));
    expect(repair).toHaveBeenCalledWith("link-old");
    await user.click(screen.getByRole("button", { name: "Remove link Old draft" }));
    expect(remove).toHaveBeenCalledWith("link-old");
  });
});
