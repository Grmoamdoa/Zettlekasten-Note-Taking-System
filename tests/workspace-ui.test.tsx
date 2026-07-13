import { render, screen, waitFor } from "@testing-library/react";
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
    await user.click(screen.getByTestId("note-systems-note"));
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
    await user.click(screen.getByTestId("note-systems-note"));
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
});
