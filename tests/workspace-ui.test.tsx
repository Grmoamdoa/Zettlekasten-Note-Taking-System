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

  it("switches to the unbounded canvas and exposes fit controls", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await user.click(screen.getByRole("button", { name: "Canvas" }));
    expect(await screen.findByTestId("note-stage")).toHaveClass("infinite-canvas-area");
    expect(screen.getByRole("button", { name: "Fit canvas content" })).toBeInTheDocument();
  });

  it("has no serious or critical automated accessibility violations", async () => {
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    const results = await axe.run(document.body, { resultTypes: ["violations"] });
    const severe = results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical");
    expect(severe.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
  });
});
