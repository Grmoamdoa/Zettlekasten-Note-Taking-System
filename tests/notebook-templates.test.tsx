import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Workspace } from "../app/workspace";

describe("notebook material and templates", () => {
  it("offers PDF material as either a page template or a transformable element", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });

    await user.upload(screen.getByLabelText("Material file input"), new File(["pdf"], "field-notes.pdf", { type: "application/pdf" }));

    const dialog = await screen.findByRole("dialog", { name: "How should this material be used?" });
    expect(dialog).toHaveTextContent("field-notes.pdf");
    expect(screen.getByRole("button", { name: /Use as notebook template/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Place as a separate element/ })).toBeInTheDocument();
  });

  it("adds imported PNG templates to the dashboard template section", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });

    await user.upload(screen.getByLabelText("Notebook template file input"), new File(["png"], "daily-sheet.png", { type: "image/png" }));

    await waitFor(() => expect(screen.getByRole("button", { name: /daily-sheet.pngPNG page skin/ })).toBeInTheDocument());
    expect(screen.getByText("PNG set as a notebook template")).toBeInTheDocument();
  });

  it("wipes existing page objects when a PNG becomes the notebook template", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.dblClick(screen.getByTestId("note-systems-note"));
    expect(screen.getByTestId("object-block-1")).toBeInTheDocument();

    await user.upload(screen.getByLabelText("Material file input"), new File(["png"], "replacement.png", { type: "image/png" }));
    await user.click(await screen.findByRole("button", { name: /Use as notebook template/ }));

    await waitFor(() => expect(screen.queryByTestId("object-block-1")).not.toBeInTheDocument());
    expect(screen.queryByTestId("object-block-2")).not.toBeInTheDocument();
    expect(screen.getByText("PNG set as a notebook template")).toBeInTheDocument();
  });

  it("maps an imported PNG template to the complete notebook page bounds", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.dblClick(screen.getByTestId("note-systems-note"));

    await user.upload(screen.getByLabelText("Material file input"), new File(["png"], "wide-template.png", { type: "image/png" }));
    await user.click(await screen.findByRole("button", { name: /Use as notebook template/ }));

    await waitFor(() => expect(screen.getByTestId("note-stage")).toHaveClass("has-bitmap-template"));
  });

  it("defaults dashboard note creation to New Notes even after browsing another folder", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await screen.findByRole("tree", { name: "Files and folders" });

    await user.click(screen.getByRole("button", { name: "Open Ideas folder" }));
    await screen.findByRole("region", { name: "File system" });
    await user.click(screen.getByRole("button", { name: "Back from file system" }));
    await user.click(screen.getByRole("button", { name: "My workspace" }));

    await user.click(screen.getByRole("button", { name: "New note" }));

    expect(screen.getByRole("combobox", { name: "Save in" })).toHaveValue("folder-new-notes");
  });
});
