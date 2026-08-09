import { createRef } from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ActiveProjectTrace, isRepeatedTraceStation } from "../app/navigation-trace-model";
import { PathWeaveDialog } from "../app/path-weave-dialog";

const trace: ActiveProjectTrace = {
  projectId: "workspace-main",
  cursor: 2,
  seed: "followed-link",
  stations: [
    { occurrenceId: "note:one", canonicalId: "note:one", kind: "note", label: "First note", pageId: "one-1", pageOrdinal: 1, location: [] },
    { occurrenceId: "note:two", canonicalId: "note:two", kind: "note", label: "Second note", pageId: "two-1", pageOrdinal: 1, location: [] },
    { occurrenceId: "note:one:3", canonicalId: "note:one", kind: "note", label: "First note", pageId: "one-2", pageOrdinal: 2, location: [], current: true },
  ],
  transitions: [
    { id: "first", fromOccurrenceId: "note:one", toOccurrenceId: "note:two", mode: "saved-link", action: "followed-link", railFrom: "saved", railTo: "saved" },
    { id: "second", fromOccurrenceId: "note:two", toOccurrenceId: "note:one:3", mode: "saved-link", action: "followed-link", railFrom: "saved", railTo: "saved" },
  ],
};

describe("PathWeaveDialog", () => {
  it("identifies repeat status from earlier canonical stations only", () => {
    expect(trace.stations.map((_, index) => isRepeatedTraceStation(trace.stations, index))).toEqual([false, false, true]);
  });

  it("marks only later occurrences while retaining page metadata", () => {
    render(<PathWeaveDialog open currentLabel="First note" activeTrace={trace} onNavigateStation={() => undefined} onNavigateLocation={() => undefined} onClose={() => undefined} popoverRef={createRef()} listRef={createRef()} />);

    const dialog = screen.getByRole("dialog", { name: "Journey to First note" });
    const stations = within(dialog).getAllByRole("listitem").filter((item) => item.hasAttribute("data-station-id"));
    expect(within(stations[0]).queryByText("Repeated")).not.toBeInTheDocument();
    expect(within(stations[1]).queryByText("Repeated")).not.toBeInTheDocument();
    expect(within(stations[2]).getByText("Repeated")).toBeInTheDocument();
    expect(within(stations[2]).getByText("Page 2")).toBeInTheDocument();
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
  });
});
