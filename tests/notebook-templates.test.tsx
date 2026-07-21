import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Workspace } from "../app/workspace";

const openSidebar = async (user: ReturnType<typeof userEvent.setup>) => {
  if (!screen.queryByRole("complementary", { name: "Workspace" })) {
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  }
};

describe("notebook material and templates", () => {
  it("offers PDF material as either a page template or a transformable element", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSidebar(user);
    await user.dblClick(screen.getByTestId("note-systems-note"));

    await user.upload(screen.getByLabelText("Material file input"), new File(["pdf"], "field-notes.pdf", { type: "application/pdf" }));

    const dialog = await screen.findByRole("dialog", { name: "How should this material be used?" });
    expect(dialog).toHaveTextContent("field-notes.pdf");
    expect(screen.getByRole("button", { name: /Background only/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Place as a separate element/ })).toBeInTheDocument();
  });

  it("files dashboard image and PDF imports directly in Imported Material without asking for notebook use", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });

    await user.upload(screen.getByLabelText("Material file input"), new File(["source"], "dashboard-source.png", { type: "image/png" }));

    expect(screen.queryByRole("dialog", { name: "How should this material be used?" })).not.toBeInTheDocument();
    expect(await screen.findAllByText("dashboard-source.png")).not.toHaveLength(0);
    expect(screen.getByText("1 file added to Imported Material")).toBeInTheDocument();

    await user.upload(screen.getByLabelText("Material file input"), new File(["source"], "dashboard-source.pdf", { type: "application/pdf" }));

    expect(screen.queryByRole("dialog", { name: "How should this material be used?" })).not.toBeInTheDocument();
    expect(await screen.findAllByText("dashboard-source.pdf")).not.toHaveLength(0);
    expect(screen.getByText("1 file added to Imported Material")).toBeInTheDocument();
  });

  it("imports several dashboard materials in selected order as one deterministic batch", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });

    const input = screen.getByLabelText("Material file input");
    expect(input).toHaveAttribute("multiple");
    await user.upload(input, [
      new File(["first"], "batch-first.png", { type: "image/png" }),
      new File(["second"], "batch-second.pdf", { type: "application/pdf" }),
    ]);

    expect(await screen.findAllByText("batch-first.png")).not.toHaveLength(0);
    expect(await screen.findAllByText("batch-second.pdf")).not.toHaveLength(0);
    expect(await screen.findByText("2 files added to Imported Material")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "How should this material be used?" })).not.toBeInTheDocument();
  });

  it("asks once before placing a notebook material batch and places every file", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSidebar(user);
    await user.dblClick(screen.getByTestId("note-systems-note"));

    await user.upload(screen.getByLabelText("Material file input"), [
      new File(["first"], "notebook-first.png", { type: "image/png" }),
      new File(["second"], "notebook-second.png", { type: "image/png" }),
    ]);
    const dialog = await screen.findByRole("dialog", { name: "How should these materials be used?" });
    expect(dialog).toHaveTextContent("2 files selected");
    await user.click(within(dialog).getByRole("button", { name: /Place all as separate elements/ }));

    const firstImage = await screen.findByAltText("notebook-first.png");
    const secondImage = await screen.findByAltText("notebook-second.png");
    expect(firstImage).toBeInTheDocument();
    expect(secondImage).toBeInTheDocument();
    expect([
      firstImage.closest<HTMLElement>(".attachment-card")?.style.left,
      firstImage.closest<HTMLElement>(".attachment-card")?.style.top,
    ]).not.toEqual([
      secondImage.closest<HTMLElement>(".attachment-card")?.style.left,
      secondImage.closest<HTMLElement>(".attachment-card")?.style.top,
    ]);
    expect(screen.queryByRole("dialog", { name: "How should these materials be used?" })).not.toBeInTheDocument();
  });

  it("adds imported PNG templates to the dashboard template section", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });

    await user.upload(screen.getByLabelText("Notebook template file input"), new File(["png"], "daily-sheet.png", { type: "image/png" }));
    await user.click(await screen.findByRole("button", { name: /Background only/ }));

    await waitFor(() => expect(screen.getByRole("button", { name: /daily-sheet.pngPNG page skin/ })).toBeInTheDocument());
    expect(screen.getByText("PNG set as a notebook template (background only)")).toBeInTheDocument();
  });

  it("wipes existing page objects when a PNG becomes the notebook template", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.dblClick(screen.getByTestId("note-systems-note"));
    expect(screen.getByTestId("object-block-1")).toBeInTheDocument();

    await user.upload(screen.getByLabelText("Material file input"), new File(["png"], "replacement.png", { type: "image/png" }));
    await user.click(await screen.findByRole("button", { name: /Background only/ }));

    await waitFor(() => expect(screen.queryByTestId("object-block-1")).not.toBeInTheDocument());
    expect(screen.queryByTestId("object-block-2")).not.toBeInTheDocument();
    expect(screen.getByText("PNG set as a notebook template (background only)")).toBeInTheDocument();
  });

  it("maps an imported PNG template to the complete notebook page bounds", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.dblClick(screen.getByTestId("note-systems-note"));

    await user.upload(screen.getByLabelText("Material file input"), new File(["png"], "wide-template.png", { type: "image/png" }));
    await user.click(await screen.findByRole("button", { name: /Background only/ }));

    await waitFor(() => expect(screen.getByTestId("note-stage")).toHaveClass("has-bitmap-template"));
  });

  it("defaults dashboard note creation to New Notes even after browsing another folder", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });

    await user.click(screen.getByRole("button", { name: "Open Ideas folder" }));
    await screen.findByRole("region", { name: "File system" });
    await user.click(screen.getByRole("button", { name: "Back from file system" }));
    await user.click(screen.getByRole("button", { name: "My workspace" }));

    await user.click(screen.getAllByRole("button", { name: "New note or canvas" }).find((button) => button.classList.contains("primary-action"))!);

    expect(screen.getByRole("combobox", { name: "Save in" })).toHaveValue("folder-new-notes");
  });
});
