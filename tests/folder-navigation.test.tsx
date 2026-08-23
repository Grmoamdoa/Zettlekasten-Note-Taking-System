import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Workspace } from "../app/workspace";

const openSidebar = async (user: ReturnType<typeof userEvent.setup>) => {
  await waitFor(() => expect(screen.queryByText("Loading workspace…")).not.toBeInTheDocument(), { timeout: 5_000 });
  if (!screen.queryByRole("complementary", { name: "Workspace" })) {
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  }
};

// Real raster-fixture analysis is intentionally CPU-heavy and shares the
// bounded four-worker test pool. Navigation remains synchronous from the
// user's perspective, but React/JSDOM may need more than its 1s default to
// publish the destination while another worker is evaluating full-size PNGs.
const findFileSystem = () => screen.findByRole("region", { name: "File system" }, { timeout: 5_000 });

describe("folder navigation", () => {
  it("opens a note's directory-bar folder in the full file system and returns with Back", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });

    await user.dblClick(screen.getByTestId("note-capture-note"));
    const directoryBar = await screen.findByRole("navigation", { name: "Current location" });
    expect(directoryBar).toHaveTextContent("New Notes");
    await user.click(within(directoryBar).getByRole("button", { name: "New Notes" }));

    const fileSystem = await findFileSystem();
    expect(within(fileSystem).getByRole("heading", { name: "New Notes", level: 1 })).toBeInTheDocument();
    expect(within(fileSystem).getByRole("navigation", { name: "File path" })).toHaveTextContent("WorkspaceNew Notes");

    await user.click(within(fileSystem).getByRole("button", { name: "Back from file system" }));
    await waitFor(() => expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("Quick capture"));
  });

  it("returns from a sidebar folder to the dashboard that launched it, then supports Forward", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });

    await user.click(screen.getByRole("button", { name: "Open Ideas folder" }));
    expect(await findFileSystem()).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Current location" })).not.toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "File path" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Ideas", level: 1 })).toBeInTheDocument();

    const back = screen.getByRole("button", { name: "Back from file system" });
    expect(back).toBeEnabled();
    await user.click(back);
    await waitFor(() => expect(screen.queryByRole("region", { name: "File system" })).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "Welcome back." })).toBeInTheDocument();

    const forward = screen.getByTestId("forward-button");
    expect(forward).toBeEnabled();
    await user.click(forward);
    expect(await screen.findByRole("heading", { name: "Ideas", level: 1 })).toBeInTheDocument();
  });

  it("returns from the file system to the exact note page that launched it", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });

    await user.dblClick(screen.getByTestId("note-systems-note"));
    await user.click(screen.getByRole("tab", { name: "Pages" }));
    await user.click(screen.getByTestId("page-systems-2"));
    expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("Interaction model");

    await user.click(screen.getByRole("tab", { name: "Files" }));
    await user.click(screen.getByRole("button", { name: "All Files" }));
    await user.click(screen.getByRole("button", { name: "Back from file system" }));

    expect(await screen.findByRole("navigation", { name: "Current location" })).toHaveTextContent("A system for connected thought");
    expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("Interaction model");
    expect(screen.getByRole("complementary", { name: "Workspace" })).toHaveClass("is-autohide");
    expect(screen.getByRole("complementary", { name: "Workspace" })).not.toHaveClass("is-proximity-visible");
  });

  it("opens the New Notes folder from the dashboard and shows imported filenames", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });

    await user.upload(screen.getByLabelText("Explorer file input"), new File(["source"], "meeting-handout.png", { type: "image/png" }));
    const importedRow = await screen.findByRole("button", { name: "Open meeting-handout.png" });
    expect(importedRow).toHaveTextContent("meeting-handout.png");

    await user.click(screen.getByRole("button", { name: /New NotesDefault destination/ }));
    expect(await screen.findByRole("heading", { name: "New Notes", level: 1 })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back from file system" }));
    expect(await screen.findByRole("heading", { name: "Welcome back." })).toBeInTheDocument();
  });

  it("opens a Workspace Sheet file at its selected explorer location and omits folder link actions", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.upload(screen.getByLabelText("Explorer file input"), new File(["source"], "sheet-source.png", { type: "image/png" }));

    if (!screen.queryByRole("tree", { name: "Files and folders" })) await openSidebar(user);
    const tree = screen.getByRole("tree", { name: "Files and folders" });
    const fileRow = (await within(tree).findByText("sheet-source.png")).closest<HTMLElement>("[role=treeitem]")!;
    await user.click(within(fileRow).getByRole("button", { name: "Actions for sheet-source.png" }));
    await user.click(within(screen.getByRole("menu", { name: "sheet-source.png actions" })).getByRole("menuitem", { name: "Go to File" }));

    expect(await findFileSystem()).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Imported Material", level: 1 })).toBeInTheDocument();
    expect(screen.getByTestId(/explorer-file-/)).toHaveClass("selected");
    expect(screen.queryByRole("button", { name: /Link from .*folder/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Link from sheet-source.png" }));
    const picker = await screen.findByRole("dialog", { name: "Choose a destination" });
    await user.click(within(picker).getAllByRole("button", { name: /A system for connected thought/ })[0]);
    expect(screen.queryByRole("dialog", { name: "Connections for sheet-source.png" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Actions for sheet-source.png" }));
    const fileMenu = screen.getByRole("menu", { name: "sheet-source.png actions" });
    const connections = within(fileMenu).getByRole("region", { name: "Connections for sheet-source.png" });
    expect(within(connections).getByText("Connections")).toBeInTheDocument();
    expect(within(connections).getByText("A system for connected thought")).toBeInTheDocument();
    expect(within(connections).getByRole("menuitem", { name: "Open connection to A system for connected thought" })).toBeInTheDocument();
  });

  it("provides a real All Folders scope and locates exact folder and note records from their actions", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await user.click(screen.getByRole("button", { name: "All Folders" }));
    const explorer = await findFileSystem();
    expect(screen.getByRole("heading", { name: "All folders", level: 1 })).toBeInTheDocument();
    expect(within(explorer).getByRole("gridcell", { name: "Knowledge systems" })).toBeInTheDocument();

    await user.click(within(explorer).getByRole("button", { name: "Actions for Knowledge systems" }));
    await user.click(within(screen.getByRole("menu", { name: "Knowledge systems actions" })).getByRole("menuitem", { name: "Go to File" }));
    expect(await screen.findByRole("heading", { name: "Ideas", level: 1 })).toBeInTheDocument();
    expect(screen.getByTestId("explorer-folder-folder-knowledge")).toHaveClass("selected");

    await user.click(within(explorer).getByRole("button", { name: "All notes & canvases" }));
    await user.click(within(explorer).getByRole("button", { name: "Actions for A system for connected thought" }));
    await user.click(within(screen.getByRole("menu", { name: "A system for connected thought actions" })).getByRole("menuitem", { name: "Go to File" }));
    expect(await screen.findByRole("heading", { name: "Knowledge systems", level: 1 })).toBeInTheDocument();
    expect(screen.getByTestId("explorer-note-systems-note")).toHaveClass("selected");
  });

  it("moves multiple selected files through one destination choice and keeps them selected", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await user.upload(screen.getByLabelText("Explorer file input"), [
      new File(["a"], "batch-a.txt", { type: "text/plain" }),
      new File(["b"], "batch-b.txt", { type: "text/plain" }),
    ]);
    await user.click(screen.getByRole("button", { name: "All Folders" }));
    const explorer = await findFileSystem();
    await user.click(within(explorer).getByRole("button", { name: "All files" }));

    fireEvent.click(within(explorer).getByRole("gridcell", { name: "batch-a.txt" }), { ctrlKey: true });
    fireEvent.click(within(explorer).getByRole("gridcell", { name: "batch-b.txt" }), { ctrlKey: true });
    await user.click(within(explorer).getByRole("button", { name: "Move 2 selected items" }));
    const dialog = await screen.findByRole("dialog", { name: "Move 2 selected items" });
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Move selected items to" }), "folder-new-notes");
    await user.click(within(dialog).getByRole("button", { name: "Move items" }));

    expect(await screen.findByRole("heading", { name: "All files", level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "New Notes", level: 1 })).not.toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: "batch-a.txt" })).toHaveClass("selected");
    expect(screen.getByRole("gridcell", { name: "batch-b.txt" })).toHaveClass("selected");
  });

  it("does not include the opened system folder when moving only its selected files", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await user.upload(screen.getByLabelText("Explorer file input"), [
      new File(["a"], "folder-batch-a.txt", { type: "text/plain" }),
      new File(["b"], "folder-batch-b.txt", { type: "text/plain" }),
    ]);
    await user.click(screen.getByRole("button", { name: "All Folders" }));
    const explorer = await findFileSystem();
    await user.click(within(screen.getByRole("complementary", { name: "File locations" })).getByRole("button", { name: /Imported Material/ }));
    expect(await screen.findByRole("heading", { name: "Imported Material", level: 1 })).toBeInTheDocument();

    fireEvent.click(within(explorer).getByRole("gridcell", { name: "folder-batch-a.txt" }), { ctrlKey: true });
    fireEvent.click(within(explorer).getByRole("gridcell", { name: "folder-batch-b.txt" }), { ctrlKey: true });
    await user.click(within(explorer).getByRole("button", { name: "Move 2 selected items" }));
    const dialog = await screen.findByRole("dialog", { name: "Move 2 selected items" });
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Move selected items to" }), "folder-new-notes");
    await user.click(within(dialog).getByRole("button", { name: "Move items" }));

    expect(await screen.findByRole("heading", { name: "Imported Material", level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Move .* selected items/ })).not.toBeInTheDocument();
    expect(screen.queryByText("System folders cannot be moved.")).not.toBeInTheDocument();
  });

  it("uses a note's durable normalized title when a note-origin link creates a new note", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await user.click(screen.getByRole("button", { name: "All Folders" }));
    const explorer = await findFileSystem();
    await user.click(within(explorer).getByRole("button", { name: "All notes & canvases" }));
    await user.click(within(explorer).getByRole("button", { name: "Link from A system for connected thought" }));
    const picker = await screen.findByRole("dialog", { name: "Choose a destination" });
    await user.click(within(picker).getByRole("button", { name: "Create and link a notebook note" }));
    await user.click(screen.getByRole("button", { name: "Back from file system" }));
    await user.click(screen.getByRole("button", { name: "Back from file system" }));

    const newNotes = (await screen.findByTestId("folder-folder-new-notes")).parentElement!;
    expect(newNotes).toHaveTextContent("A system for connected thought");
    expect(newNotes).not.toHaveTextContent("Untitled note");
  });

  it("keeps file Connections visible when an imported image opens on its notebook page", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.dblClick(screen.getByTestId("note-systems-note"));

    await user.upload(screen.getByLabelText("Material file input"), new File(["image"], "opened-source.png", { type: "image/png" }));
    await user.click(await screen.findByRole("button", { name: /Place as a separate element/ }));
    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    await user.click(screen.getByRole("menuitem", { name: "File system" }));
    const explorer = await findFileSystem();
    await user.click(within(explorer).getByRole("button", { name: "All files" }));

    await user.click(within(explorer).getByRole("button", { name: "Link from opened-source.png" }));
    const picker = await screen.findByRole("dialog", { name: "Choose a destination" });
    await user.click(within(picker).getAllByRole("button", { name: /Source material & excerpts/ })[0]);
    await user.dblClick(within(explorer).getByRole("gridcell", { name: "opened-source.png" }));
    await user.click(screen.getByRole("button", { name: "Page settings" }));

    const fileConnections = await screen.findByRole("region", { name: "Connections for opened-source.png" });
    expect(fileConnections).toHaveTextContent("Connections created from this file");
    expect(screen.getByText("Links from this file")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Source material & excerptsLinked from opened-source.png/ })).toBeInTheDocument();
  });

  it("shows explorer-created notebook links at note scope instead of losing them under page scope", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    await user.click(screen.getByRole("menuitem", { name: "File system" }));
    const explorer = await findFileSystem();
    await user.click(within(explorer).getByRole("button", { name: "All notes & canvases" }));

    await user.click(within(explorer).getByRole("button", { name: "Link from A system for connected thought" }));
    const picker = await screen.findByRole("dialog", { name: "Choose a destination" });
    await user.click(within(picker).getAllByRole("button", { name: /Quick capture/ })[0]);

    await user.click(within(explorer).getByRole("button", { name: "Actions for A system for connected thought" }));
    const noteMenuConnections = within(explorer).getByRole("region", { name: "Connections for A system for connected thought" });
    expect(within(noteMenuConnections).getByText("Quick capture")).toBeInTheDocument();
    await user.click(within(explorer).getByRole("button", { name: "Actions for A system for connected thought" }));

    await user.dblClick(within(explorer).getByRole("gridcell", { name: "A system for connected thought" }));
    await user.click(screen.getByRole("button", { name: "Page settings" }));
    const noteConnections = await screen.findByRole("region", { name: "Links from note A system for connected thought" });
    expect(within(noteConnections).getByText("Quick capture")).toBeInTheDocument();
    expect(screen.getByText("Links on this page")).toBeInTheDocument();
  });

  it("closes the workspace menu when a pointer lands outside it", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    const trigger = await screen.findByRole("button", { name: "Workspace menu" });
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"));
    expect(screen.queryByRole("button", { name: "Export workspace" })).not.toBeInTheDocument();
  });
});
