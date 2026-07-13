import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { Workspace } from "../app/workspace";

describe("workspace interactions", () => {
  it("creates pages and exposes complete keyboard-accessible panels", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    expect(await screen.findByRole("navigation", { name: "Current location" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Pages" }));
    const before = screen.getAllByTestId(/^page-/).length;
    await user.click(screen.getByRole("button", { name: "Add page" }));
    await waitFor(() => expect(screen.getAllByTestId(/^page-/)).toHaveLength(before + 1));
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
  });

  it("opens the deep-link destination dialog with the keyboard", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await user.keyboard("{Meta>}k{/Meta}");
    expect(await screen.findByRole("dialog", { name: "Choose a destination" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search notes and pages…")).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("chooses a permanent canvas when creating a note", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await user.click(screen.getByTestId("new-note-button"));
    const dialog = await screen.findByRole("dialog", { name: "Create a note" });
    await user.type(screen.getByPlaceholderText("Untitled note"), "Spatial ideas");
    await user.click(screen.getByRole("button", { name: /CanvasOpen spatial workspace/ }));
    await user.click(screen.getByRole("button", { name: "Create canvas" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await screen.findByTestId("note-stage")).toHaveClass("infinite-canvas-area");
    expect(screen.getByRole("button", { name: "Fit canvas content" })).toBeInTheDocument();
    expect(screen.getByLabelText("Canvas note; surface is fixed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Notebook" })).not.toBeInTheDocument();
  });

  it("closes the workspace menu after running an action", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    const menu = await screen.findByRole("button", { name: "Workspace menu" });
    await user.click(menu);
    await user.click(screen.getAllByRole("button", { name: "Dashboard" })[0]);
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Export workspace" })).not.toBeInTheDocument();
  });

  it("keeps typed rich text in normal left-to-right order", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await user.dblClick(screen.getByTestId("note-systems-note"));
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(editor);
    await user.keyboard("{Meta>}a{/Meta}abc");
    expect(editor).toHaveTextContent("abc");
    expect(editor).toHaveAttribute("dir", "ltr");
  });

  it("follows a linked text span with a single click", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await user.dblClick(screen.getByTestId("note-systems-note"));
    const link = await screen.findByRole("link", { name: "References preserve the surrounding network." });
    await user.click(link);
    await waitFor(() => expect(screen.getByLabelText("Note title")).toHaveValue("Source material & excerpts"));
  });

  it("has no serious or critical automated accessibility violations", async () => {
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    const results = await axe.run(document.body, { resultTypes: ["violations"] });
    const severe = results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical");
    expect(severe.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
  });

  it("behaves like an expandable explorer with inline rename", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.click(screen.getByRole("button", { name: "Collapse Ideas" }));
    expect(screen.queryByTestId("note-systems-note")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Expand Ideas" }));
    await user.click(screen.getByRole("button", { name: "Rename Ideas" }));
    const input = screen.getByRole("textbox", { name: "Rename Ideas" });
    await user.clear(input);
    await user.type(input, "Projects{Enter}");
    expect(screen.getByRole("button", { name: "Collapse Projects" })).toBeInTheDocument();
  });

  it("moves explorer items by drag and drop", async () => {
    render(<Workspace />);
    await screen.findByRole("tree", { name: "Files and folders" });
    const dragData = new Map<string, string>();
    const dataTransfer = { setData: (type: string, value: string) => dragData.set(type, value), getData: (type: string) => dragData.get(type) ?? "" };
    fireEvent.dragStart(screen.getByTestId("note-systems-note"), { dataTransfer });
    fireEvent.dragOver(screen.getByTestId("folder-folder-research"), { dataTransfer });
    fireEvent.drop(screen.getByTestId("folder-folder-research"), { dataTransfer });
    expect(dragData.get("application/x-lattice-explorer")).toContain("systems-note");
    expect(screen.getByTestId("folder-folder-research")).not.toHaveClass("drop-target");
  });

  it("imports standalone explorer files and exposes them as direct link targets", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.upload(screen.getByLabelText("Explorer file input"), new File(["hello"], "research.txt", { type: "text/plain" }));
    expect(await screen.findByText("research.txt")).toBeInTheDocument();
    await user.dblClick(screen.getByTestId("note-systems-note"));
    await user.click(screen.getAllByRole("button", { name: "Create deep link" })[0]);
    expect(await screen.findByRole("button", { name: /research.txtFile · Inbox/ })).toBeInTheDocument();
  });
});
