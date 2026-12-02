import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Workspace, workspaceStorage } from "../app/workspace";
import { starterWorkspace } from "../app/starter-workspace";
import { COLOR_THEME_STORAGE_KEY, UI_SIZE_STORAGE_KEY } from "../app/interface-settings";
import { TOOLBAR_CONTROLS, TOOLBAR_PREFERENCES_STORAGE_KEY } from "../app/toolbar-settings";
import { WORKSPACE_LOCATION_STORAGE_KEY } from "../app/workspace-location";

const CONTINUOUS_BOTTOM_ARM_DELAY_FOR_TEST = 120;

const openSidebar = async (user: ReturnType<typeof userEvent.setup>) => {
  if (!screen.queryByRole("complementary", { name: "Workspace" })) {
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  }
};

const openSystemNote = async (user: ReturnType<typeof userEvent.setup>) => {
  await openSidebar(user);
  await user.dblClick(screen.getByTestId("note-systems-note"));
  const settings = screen.getByRole("button", { name: "Page settings" });
  if (settings.getAttribute("aria-expanded") !== "true") await user.click(settings);
  const expandToolbar = screen.queryByRole("button", { name: "Expand formatting toolbar" });
  if (expandToolbar) await user.click(expandToolbar);
};

const placeCollapsedCaret = (node: Node, offset = 0) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  document.dispatchEvent(new Event("selectionchange"));
};

const currentSelectionEditor = () => {
  const node = window.getSelection()?.anchorNode;
  const element = node instanceof HTMLElement ? node : node?.parentElement;
  return element?.closest<HTMLElement>("[data-editor-id]") ?? null;
};

const saveSingleFieldLayout = async (user: ReturnType<typeof userEvent.setup>, name: string, multiline = true, fieldNames: string[] = []) => {
  await user.click(screen.getByRole("tab", { name: "Properties" }));
  await user.click(screen.getByRole("button", { name: "Design layout" }));
  const dialog = await screen.findByRole("dialog", { name: "Design writing layout" });
  const nameInput = within(dialog).getByRole("textbox", { name: "Layout name" });
  await user.clear(nameInput);
  await user.type(nameInput, name);
  const names = fieldNames.length ? fieldNames : [undefined];
  for (const fieldName of names) {
    await user.click(within(dialog).getByRole("button", { name: "Add writing field" }));
    if (fieldName) {
      const fieldNameInput = within(dialog).getByRole("textbox", { name: /^Name(?: for Field \d+)?$/ });
      await user.clear(fieldNameInput);
      await user.type(fieldNameInput, fieldName);
    }
    if (!multiline) {
      const textType = within(dialog).queryByRole("combobox", { name: /Text type/ });
      if (textType) await user.selectOptions(textType, "single-line");
      else await user.click(within(dialog).getByRole("checkbox", { name: "Multiline" }));
    }
  }
  await user.click(within(dialog).getByRole("button", { name: "Save layout" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
};

describe("workspace interactions", () => {
  beforeEach(async () => {
    await workspaceStorage.clearWorkspace(true);
    window.localStorage.clear();
  });

  it("renders the Knowledge Overview hierarchy with every dashboard destination", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });

    for (const name of ["Continue working", "Workspace at a glance", "Recent notes & canvases", "Linked items awaiting content", "Sources & imports", "Start from a template", "Folders"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
    expect(screen.getByText(/Existing link targets with no non-title material/)).toBeInTheDocument();
    expect(screen.getByText("Every linked target has authored content.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "New note or canvas" }).some((button) => button.classList.contains("primary-action"))).toBe(true);
    expect(screen.getByRole("button", { name: "Import material" })).toBeInTheDocument();
    const destinations = screen.getByRole("region", { name: "Workspace at a glance" });
    expect(within(destinations).getByRole("button", { name: /New Notes/ })).toBeInTheDocument();
    expect(within(destinations).getByRole("button", { name: /Imported Material/ })).toBeInTheDocument();
    expect(within(destinations).getByRole("button", { name: /References/ })).toBeInTheDocument();
    const folders = screen.getByRole("region", { name: "Folders" });
    expect(within(folders).getByRole("button", { name: "View all" })).toBeInTheDocument();
    expect(within(folders).queryByRole("button", { name: /Open full file system/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("textbox", { name: "Search dashboard" }));
    expect(screen.getByRole("complementary", { name: "Workspace" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Search" })).toHaveAttribute("aria-selected", "true");
  });

  it("uses dashboard activity instead of repeating the last-edited note", async () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.notes = workspace.notes.map((note) => note.id === "source-note"
      ? { ...note, activity: { openCount: 7, editSessionCount: 3, lastOpenedAt: "2026-08-10T00:00:00.000Z", lastEditedAt: "2026-08-10T00:05:00.000Z" } }
      : note);
    await workspaceStorage.saveWorkspace(workspace);

    render(<Workspace />);
    const continuePanel = await screen.findByRole("region", { name: "Continue working" });
    expect(await within(continuePanel).findByRole("button", { name: /Most active.*Source material & excerpts.*3 edit sessions · 7 opens/ })).toBeInTheDocument();
    expect(within(continuePanel).queryByText("Last edited")).not.toBeInTheDocument();
  });

  it("restores the active note, page, and inspector after a reload", async () => {
    const user = userEvent.setup();
    const view = render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });
    await openSystemNote(user);
    await user.click(screen.getByRole("button", { name: "Next notebook page" }));
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 2 of 3");

    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(WORKSPACE_LOCATION_STORAGE_KEY) ?? "null")).toMatchObject({
      version: 1,
      workspaceId: starterWorkspace.id,
      location: { kind: "note", noteId: "systems-note", pageId: "systems-2", rightOpen: true, inspectorTab: "references" },
    }));

    view.unmount();
    render(<Workspace />);

    expect(await screen.findByLabelText("Notebook page position")).toHaveTextContent("Page 2 of 3");
    expect(screen.getByTestId("filmstrip-page-systems-2")).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Page settings" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByRole("heading", { name: "Welcome back.", level: 1 })).not.toBeInTheDocument();
  });

  it("falls back to the dashboard when the saved location no longer exists", async () => {
    window.localStorage.setItem(WORKSPACE_LOCATION_STORAGE_KEY, JSON.stringify({
      version: 1,
      workspaceId: starterWorkspace.id,
      location: { kind: "note", noteId: "missing-note", pageId: "missing-page", rightOpen: true, inspectorTab: "properties" },
    }));

    render(<Workspace />);

    expect(await screen.findByRole("heading", { name: "Welcome back.", level: 1 })).toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(WORKSPACE_LOCATION_STORAGE_KEY) ?? "null")).toMatchObject({
      version: 1,
      workspaceId: starterWorkspace.id,
      location: { kind: "dashboard" },
    }));
  });

  it("restores the active file-system folder and view after a reload", async () => {
    window.localStorage.setItem(WORKSPACE_LOCATION_STORAGE_KEY, JSON.stringify({
      version: 1,
      workspaceId: starterWorkspace.id,
      location: { kind: "directory", folderId: "folder-ideas", scope: "all", view: "list", sort: "updated" },
    }));

    render(<Workspace />);

    const fileSystem = await screen.findByRole("region", { name: "File system" });
    expect(within(fileSystem).getByRole("heading", { name: "Ideas", level: 1 })).toBeInTheDocument();
    expect(within(fileSystem).getByRole("button", { name: "List view" })).toHaveAttribute("aria-pressed", "true");
  });

  it("returns one canonical result when a note-name search matches several pages", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });
    const search = screen.getByRole("textbox", { name: "Search dashboard" });
    await user.click(search);
    await user.type(search, "A system for connected thought");

    await waitFor(() => expect(document.querySelectorAll(".search-results > button")).toHaveLength(1));
    expect(document.querySelector(".search-results > button")).toHaveTextContent("A system for connected thought");
  });

  it("opens References as a history-aware living map and navigates from its real item titles", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    const destinations = await screen.findByRole("region", { name: "Workspace at a glance" });

    await user.click(within(destinations).getByRole("button", { name: /References/ }));
    expect(await screen.findByRole("heading", { name: "Workspace link map", level: 1 })).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "Current location" })).getByRole("button", { name: "References" })).toBeInTheDocument();
    const accessibility = await axe.run(document.body, { resultTypes: ["violations"] });
    expect(accessibility.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical")).toEqual([]);

    const items = screen.getByRole("navigation", { name: "Map items" });
    await user.click(within(items).getByRole("button", { name: /A system for connected thought/ }));
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(await screen.findByTestId("note-stage")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Workspace link map" })).not.toBeInTheDocument();

    await user.click(screen.getByTestId("back-button"));
    expect(await screen.findByRole("heading", { name: "Workspace link map", level: 1 })).toBeInTheDocument();
    await user.click(screen.getByTestId("back-button"));
    expect(await screen.findByRole("heading", { name: "Welcome back.", level: 1 })).toBeInTheDocument();
    await user.click(screen.getByTestId("forward-button"));
    expect(await screen.findByRole("heading", { name: "Workspace link map", level: 1 })).toBeInTheDocument();
  });

  it("creates pages and exposes complete keyboard-accessible panels", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    expect(await screen.findByRole("navigation", { name: "Current location" })).toBeInTheDocument();
    await openSidebar(user);
    await user.click(screen.getByRole("tab", { name: "Pages" }));
    const before = screen.getAllByTestId(/^page-/).length;
    await user.click(screen.getByRole("button", { name: "Add page" }));
    await waitFor(() => expect(screen.getAllByTestId(/^page-/)).toHaveLength(before + 1));
    await user.click(screen.getByRole("button", { name: "Expand formatting toolbar" }));
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
  });

  it("keeps Add page fresh while Duplicate retains an imported page surface", async () => {
    const workspace = structuredClone(starterWorkspace);
    const source = workspace.notes.find((note) => note.id === "systems-note")!.pages[0];
    source.backgroundAssetId = "paper-template";
    source.backgroundMime = "application/pdf";
    source.backgroundPageNumber = 3;
    source.notebookTemplateId = "template-paper";
    source.templateContentReset = true;
    await workspaceStorage.saveWorkspace(workspace);

    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    await user.click(screen.getByRole("button", { name: "Add page" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Open Page 4" })).toHaveAttribute("aria-current", "page"));
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    expect(screen.queryByRole("button", { name: "Remove custom template" })).not.toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Duplicate Working premise" })[0]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove custom template" })).toBeInTheDocument());
  });

  it("keeps the workspace file tree without redundant surface and shortcut controls", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    const sidebar = screen.getByRole("complementary", { name: "Workspace" });

    expect(within(sidebar).getByRole("tree", { name: "Files and folders" })).toBeInTheDocument();
    expect(within(sidebar).queryByRole("region", { name: "Note surfaces" })).not.toBeInTheDocument();
    expect(within(sidebar).queryByLabelText("File shortcuts")).not.toBeInTheDocument();
    expect(within(sidebar).queryByText("Notebooks")).not.toBeInTheDocument();
    expect(within(sidebar).queryByText("Canvases")).not.toBeInTheDocument();
    expect(within(sidebar).queryByText("Folders")).not.toBeInTheDocument();
  });

  it("reserves the directory bar's desktop space while the Workspace sheet is visible", async () => {
    const user = userEvent.setup();
    render(<Workspace />);

    await openSystemNote(user);
    await openSidebar(user);
    fireEvent.pointerMove(document, { clientX: 700, clientY: 240 });
    expect(document.querySelector(".bottom-navigation")).not.toHaveClass("workspace-sheet-open");

    fireEvent.pointerMove(document, { clientX: 48, clientY: 240 });
    expect(document.querySelector(".bottom-navigation")).toHaveClass("workspace-sheet-open");

    await user.click(screen.getByRole("button", { name: "Close workspace" }));
    expect(document.querySelector(".bottom-navigation")).not.toHaveClass("workspace-sheet-open");
  });

  it("reserves the directory bar only while the Dashboard Workspace sheet is edge-revealed", async () => {
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });

    expect(document.querySelector(".bottom-navigation")).not.toHaveClass("workspace-sheet-open");
    fireEvent.pointerMove(document, { clientX: 48, clientY: 240 });
    expect(document.querySelector(".bottom-navigation")).toHaveClass("workspace-sheet-open");
    fireEvent.pointerMove(document, { clientX: 700, clientY: 240 });
    expect(document.querySelector(".bottom-navigation")).not.toHaveClass("workspace-sheet-open");
  });

  it("keeps the Workspace sheet hidden while approaching Back near the directory bar", async () => {
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });
    const sheet = screen.getByRole("complementary", { name: "Workspace" });
    const navigation = document.querySelector<HTMLElement>(".navigation-cluster");
    expect(navigation).not.toBeNull();
    vi.spyOn(navigation!, "getBoundingClientRect").mockReturnValue({ left: 36, right: 956, top: 20, bottom: 58, width: 920, height: 38, x: 36, y: 20, toJSON: () => ({}) });

    fireEvent.pointerMove(document, { clientX: 48, clientY: 40 });
    expect(sheet).not.toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(document, { clientX: 48, clientY: 140 });
    expect(sheet).toHaveClass("is-proximity-visible");
  });

  it("applies a saved layout safely to current, selected, and all matching pages without duplicating or replacing authored fields", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await saveSingleFieldLayout(user, "Scoped ruled answers");

    await user.click(screen.getByTestId("filmstrip-new-page"));
    await user.click(screen.getByTestId("filmstrip-new-page"));
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 5 of 5");

    await user.click(screen.getByRole("button", { name: "Apply layout" }));
    let dialog = await screen.findByRole("dialog", { name: "Apply writing layout" });
    expect(within(dialog).getByRole("radio", { name: "Current page" })).toBeChecked();
    await user.click(within(dialog).getByRole("button", { name: "Apply safely" }));
    const bodyEditors = screen.getAllByRole("textbox", { name: "body text block" });
    expect(bodyEditors).toHaveLength(2);
    const appliedField = [...document.querySelectorAll<HTMLElement>(".note-object.note-block")].find((element) => element.style.minHeight !== "");
    expect(appliedField).toBeDefined();
    expect(appliedField?.style.minHeight).toBe(appliedField?.style.height);
    const authored = bodyEditors.find((editor) => !(editor.textContent ?? "").trim())!;
    await user.click(authored);
    await user.type(authored, "Protected answer");

    await user.click(screen.getByRole("button", { name: "Previous notebook page" }));
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 4 of 5");
    await user.click(screen.getByRole("button", { name: "Apply layout" }));
    dialog = await screen.findByRole("dialog", { name: "Apply writing layout" });
    await user.click(within(dialog).getByRole("radio", { name: "Selected pages" }));
    expect(within(dialog).getByRole("checkbox", { name: "Page 4" })).toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: "Page 5" })).not.toBeChecked();
    await user.click(within(dialog).getByRole("button", { name: "Apply safely" }));
    expect(screen.getAllByRole("textbox", { name: "body text block" })).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Next notebook page" }));
    expect(screen.getAllByRole("textbox", { name: "body text block" })).toHaveLength(2);
    expect(screen.getByText("Protected answer")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Apply layout" }));
    dialog = await screen.findByRole("dialog", { name: "Apply writing layout" });
    await user.click(within(dialog).getByRole("radio", { name: "All matching pages" }));
    await user.click(within(dialog).getByRole("button", { name: "Apply safely" }));

    await user.click(screen.getByTestId("filmstrip-page-systems-1"));
    expect(screen.getAllByRole("textbox", { name: "body text block" })).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: "Open Page 4" }));
    expect(screen.getAllByRole("textbox", { name: "body text block" })).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Open Page 5" }));
    expect(screen.getAllByRole("textbox", { name: "body text block" })).toHaveLength(2);
    expect(screen.getByText("Protected answer")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Apply layout" }));
    dialog = await screen.findByRole("dialog", { name: "Apply writing layout" });
    await user.click(within(dialog).getByRole("radio", { name: "All matching pages" }));
    await user.click(within(dialog).getByRole("button", { name: "Apply safely" }));
    expect(screen.getAllByRole("textbox", { name: "body text block" })).toHaveLength(2);
    expect(screen.getByText("Protected answer")).toBeInTheDocument();
  });

  it("previews temporary sample writing and calculated impact without changing the page", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await saveSingleFieldLayout(user, "Previewed answers");

    expect(screen.getByText("Previewed answers")).toBeInTheDocument();
    const existingEditorCount = screen.getAllByRole("textbox", { name: "body text block" }).length;
    await user.click(screen.getByRole("button", { name: "Apply layout" }));
    const dialog = await screen.findByRole("dialog", { name: "Apply writing layout" });
    expect(within(dialog).getByRole("region", { name: "Layout preview" })).toBeInTheDocument();
    expect(within(dialog).getByText("1 field will be added")).toBeInTheDocument();
    expect(within(dialog).getByText("1 page matched")).toBeInTheDocument();
    expect(within(dialog).getByText("Capture the useful detail.")).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Sample writing style" }), "lorem");
    expect(within(dialog).getByText("Lorem ipsum dolor sit amet.")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("switch", { name: "Sample writing" }));
    expect(within(dialog).queryByText("Lorem ipsum dolor sit amet.")).not.toBeInTheDocument();
    expect(within(dialog).getByText("Field labels shown for reference")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Lorem ipsum dolor sit amet.")).not.toBeInTheDocument();
    expect(screen.getAllByRole("textbox", { name: "body text block" })).toHaveLength(existingEditorCount);
  });

  it("opens a note-level layout library and navigates to the matching page before cross-page Apply", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await saveSingleFieldLayout(user, "Ruled overview");

    await user.click(screen.getByRole("button", { name: "Next notebook page" }));
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Template" }), "plain");
    await user.click(screen.getByRole("button", { name: "Writing layouts" }));

    const library = screen.getByRole("complementary", { name: "Writing layouts" });
    expect(within(library).getByRole("heading", { name: "Writing layouts" })).toBeInTheDocument();
    expect(within(library).getByText("Ruled overview")).toBeInTheDocument();
    await user.click(within(library).getByRole("button", { name: "Apply Ruled overview" }));

    const dialog = await screen.findByRole("dialog", { name: "Apply writing layout" });
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 1 of 3");
    expect(within(dialog).getByRole("radio", { name: "Current page" })).toBeChecked();
  });

  it("keeps library Apply on the active matching page and routes cross-page Edit to its source page", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await saveSingleFieldLayout(user, "Page-aware layout");

    await user.click(screen.getByRole("button", { name: "Next notebook page" }));
    await waitFor(() => expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 2 of 3"));
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Template" }), "ruled");
    await user.click(screen.getByRole("button", { name: "Writing layouts" }));
    let library = screen.getByRole("complementary", { name: "Writing layouts" });
    await user.click(within(library).getByRole("button", { name: "Apply Page-aware layout" }));
    const applyDialog = await screen.findByRole("dialog", { name: "Apply writing layout" });
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 2 of 3");
    expect(within(applyDialog).getByText("Only Interaction model")).toBeInTheDocument();
    await user.click(within(applyDialog).getByRole("button", { name: "Cancel" }));

    await user.click(screen.getByRole("button", { name: "Back to Page settings" }));
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Template" }), "plain");
    await user.click(screen.getByRole("button", { name: "Writing layouts" }));
    library = screen.getByRole("complementary", { name: "Writing layouts" });
    await user.click(within(library).getByRole("button", { name: "Edit Page-aware layout" }));

    const designer = await screen.findByRole("dialog", { name: "Update writing layout" });
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 1 of 3");
    expect(within(designer).getByRole("textbox", { name: "Layout name" })).toHaveValue("Page-aware layout");
  });

  it("starts from a saved note layout and safely deletes it while preserving authored text", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await saveSingleFieldLayout(user, "Protected layout");
    await user.click(screen.getByRole("button", { name: "Writing layouts" }));

    let library = screen.getByRole("complementary", { name: "Writing layouts" });
    await user.click(within(library).getByText("New layout"));
    await user.click(within(library).getByRole("menuitem", { name: "Start from saved layout" }));
    await user.click(within(library).getByRole("menuitem", { name: "Start from saved layout Protected layout" }));
    const duplicateDesigner = await screen.findByRole("dialog", { name: "Update writing layout" });
    expect(within(duplicateDesigner).getByRole("textbox", { name: "Layout name" })).toHaveValue("Protected layout copy");
    await user.click(within(duplicateDesigner).getByRole("button", { name: "Close writing layout designer" }));

    library = screen.getByRole("complementary", { name: "Writing layouts" });
    expect(within(library).getByText("Protected layout")).toBeInTheDocument();
    await user.click(within(library).getByRole("button", { name: "Apply Protected layout" }));
    const applyDialog = await screen.findByRole("dialog", { name: "Apply writing layout" });
    await user.click(within(applyDialog).getByRole("button", { name: "Apply safely" }));
    const authoredEditor = screen.getAllByRole("textbox", { name: "body text block" }).find((editor) => !(editor.textContent ?? "").trim());
    expect(authoredEditor).toBeDefined();
    await user.click(authoredEditor!);
    await user.type(authoredEditor!, "Protected authored answer");

    library = screen.getByRole("complementary", { name: "Writing layouts" });
    await user.click(within(library).getByRole("button", { name: "More actions for Protected layout" }));
    await user.click(within(library).getByRole("menuitem", { name: "Delete" }));
    expect(within(library).queryByText("Protected layout")).not.toBeInTheDocument();
    expect(screen.getByText("Protected authored answer")).toBeInTheDocument();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Delete “Protected layout”?"));
    confirm.mockRestore();
  });

  it("uses Lorem ipsum content for short preview fields", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await saveSingleFieldLayout(user, "Short preview answers", false, ["Short answer", "Date", "Week"]);

    await user.click(screen.getByRole("button", { name: "Apply layout" }));
    const dialog = await screen.findByRole("dialog", { name: "Apply writing layout" });
    expect(within(dialog).getByText("Sample entry")).toBeInTheDocument();
    expect(within(dialog).getByText("May 12, 2026")).toBeInTheDocument();
    expect(within(dialog).getByText("Week 20")).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Sample writing style" }), "lorem");
    expect(within(dialog).getByText("Lorem ipsum dolor sit amet.")).toBeInTheDocument();
    expect(within(dialog).getByText("Consectetur adipiscing elit.")).toBeInTheDocument();
    expect(within(dialog).getByText("Sed do eiusmod tempor.")).toBeInTheDocument();
    expect(within(dialog).queryByText("Sample entry")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("May 12, 2026")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("Week 20")).not.toBeInTheDocument();
  });

  it("opens the deep-link destination dialog with the keyboard", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await user.keyboard("{Meta>}k{/Meta}");
    expect(await screen.findByRole("dialog", { name: "Choose a destination" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search notes, canvases, and pages, or enter a web link")).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("creates a normalized web connection and opens it in a safe new tab", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await user.keyboard("{Meta>}k{/Meta}");
    await user.type(screen.getByPlaceholderText("Search notes, canvases, and pages, or enter a web link"), "openai.com/research");
    await user.click(screen.getByRole("button", { name: "Link to web address https://openai.com/research" }));

    await openSystemNote(user);
    const webConnection = screen.getByText("openai.com/research").closest("button");
    expect(webConnection).not.toBeNull();
    await user.click(webConnection!);
    expect(open).toHaveBeenCalledWith("https://openai.com/research", "_blank", "noopener,noreferrer");
    expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("A system for connected thought");
    open.mockRestore();
  });

  it("opens Page Settings to Connections without the opening pointer event dismissing it", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await user.dblClick(screen.getByTestId("note-systems-note"));
    const trigger = await screen.findByRole("button", { name: "Page settings" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("complementary", { name: "Page settings" })).not.toBeInTheDocument();
    await user.click(trigger);
    const settings = await screen.findByRole("complementary", { name: "Page settings" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(within(settings).getByRole("tab", { name: "Connections" })).toHaveAttribute("aria-selected", "true");
    await user.click(within(settings).getByRole("button", { name: "Close inspector" }));
    await user.click(trigger);
    expect(await screen.findByRole("complementary", { name: "Page settings" })).toBeInTheDocument();
  });

  it("edits note and page names independently in Properties", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    const noteName = screen.getByRole("textbox", { name: "Note name" });
    const pageName = screen.getByRole("textbox", { name: "Page name" });
    const visiblePageHeader = screen.getByRole("textbox", { name: "title text block" });
    const originalHeader = visiblePageHeader.textContent;
    await user.clear(noteName);
    await user.type(noteName, "User chosen note name");
    await user.keyboard("{Enter}");

    expect(screen.getByRole("navigation", { name: "Current location" }).querySelector(".current-crumb")).toHaveTextContent("User chosen note name");
    expect(pageName).toHaveValue("Working premise");
    expect(visiblePageHeader).toHaveTextContent(originalHeader!);

    await user.clear(pageName);
    await user.type(pageName, "User chosen page name");

    expect(screen.getByRole("textbox", { name: "title text block" })).toHaveTextContent("User chosen page name");
    expect(screen.getByRole("button", { name: "Open User chosen page name" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("textbox", { name: "Note name" })).toHaveValue("User chosen note name");
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 1 of 3");
  });

  it("uses the page ordinal in the directory bar when note and page titles match", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    const directoryBar = screen.getByRole("navigation", { name: "Current location" });
    expect(directoryBar.querySelector(".page-crumb")).toHaveTextContent("Working premise");

    await user.click(screen.getByRole("tab", { name: "Properties" }));
    const title = screen.getByRole("textbox", { name: "Page name" });
    await user.clear(title);
    await user.type(title, "A system for connected thought");

    expect(directoryBar.querySelector(".current-crumb")).toHaveTextContent("A system for connected thought");
    expect(directoryBar.querySelector(".page-crumb")).toHaveTextContent("Page 1");
    expect(directoryBar.querySelector(".page-crumb")).toHaveAccessibleName("Current page: A system for connected thought");

    await user.clear(title);
    await user.type(title, "Distinct page title");
    expect(directoryBar.querySelector(".page-crumb")).toHaveTextContent("Distinct page title");
  });

  it("shows one canonical page destination for a note-name link search", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await user.keyboard("{Meta>}k{/Meta}");
    const dialog = await screen.findByRole("dialog", { name: "Choose a destination" });
    await user.type(within(dialog).getByPlaceholderText("Search notes, canvases, and pages, or enter a web link"), "A system for connected thought");

    expect(within(dialog).getAllByText(/^Page ·/)).toHaveLength(1);
  });

  it("shows other page connections once in the notebook-wide Connections section and follows their exact destination", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await user.click(screen.getByRole("button", { name: "Next notebook page" }));
    await user.keyboard("{Meta>}k{/Meta}");
    const dialog = await screen.findByRole("dialog", { name: "Choose a destination" });
    await user.type(within(dialog).getByPlaceholderText("Search notes, canvases, and pages, or enter a web link"), "Source material & excerpts");
    await user.click(within(dialog).getAllByText("Source material & excerpts")[0].closest("button")!);
    await user.click(screen.getByRole("button", { name: "Previous notebook page" }));

    const connections = screen.getByRole("region", { name: "Connections across note A system for connected thought" });
    expect(within(connections).getByText("To · Page link · A system for connected thought · Interaction model")).toBeInTheDocument();
    const notebookConnection = within(connections).getByRole("button", { name: "Open notebook connection to Source material & excerpts" });
    expect(within(connections).getAllByRole("button", { name: /Open notebook connection/ })).toHaveLength(1);
    await user.click(notebookConnection);
    await waitFor(() => expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("Source material & excerpts"));
  });

  it("calls canvas files canvases and stores new canvases in New Notes by default", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    await user.click(screen.getByRole("menuitem", { name: "New note or canvas" }));
    const dialog = await screen.findByRole("dialog", { name: "Create a note" });
    await user.type(screen.getByPlaceholderText("Untitled note"), "Spatial ideas");
    await user.click(screen.getByRole("button", { name: /CanvasOpen spatial workspace/ }));
    expect(screen.getByRole("dialog", { name: "Create a canvas" })).toBe(dialog);
    expect(screen.getByPlaceholderText("Untitled canvas")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create canvas" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await screen.findByTestId("note-stage")).toHaveClass("infinite-canvas-area");
    await user.click(screen.getByRole("button", { name: "Open zoom controls" }));
    expect(screen.getByRole("button", { name: "Fit content" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close zoom controls" }));
    expect(screen.getByLabelText("Canvas; surface is fixed")).toBeInTheDocument();
    expect(screen.getByLabelText("Canvas tools")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Notebook" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Page settings" }));
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    expect(screen.getByRole("complementary", { name: "Page settings" })).toHaveTextContent("Canvas");
    expect(screen.getByRole("complementary", { name: "Page settings" })).not.toHaveTextContent("Notes use IndexedDB");
    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    await user.click(screen.getByRole("menuitem", { name: "File system" }));
    const explorer = await screen.findByRole("region", { name: "File system" });
    await user.click(within(screen.getByRole("complementary", { name: "File locations" })).getByRole("button", { name: /New Notes/ }));
    expect(await within(explorer).findByRole("gridcell", { name: "Spatial ideas" })).toHaveTextContent("Canvas");

    await user.dblClick(within(explorer).getByRole("gridcell", { name: "Spatial ideas" }));
    const zoomInput = screen.getByRole("spinbutton", { name: "Canvas zoom percentage" });
    await user.clear(zoomInput);
    await user.type(zoomInput, "125");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(zoomInput).toHaveValue(125));
    expect(document.querySelector<HTMLElement>(".canvas-world")?.style.transform).toContain("scale(1.25)");
  });

  it("consolidates workspace locations and clears selection state with Escape", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);

    const locations = screen.getByRole("region", { name: "Locations" });
    const allFiles = within(locations).getByRole("button", { name: "All Files" });
    expect(allFiles.querySelector(".lucide-file-text")).not.toBeNull();
    expect(within(locations).getByRole("button", { name: /Trash/ })).toBeInTheDocument();
    expect(document.querySelector(".workspace-files")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open file system" })).not.toBeInTheDocument();
    expect(screen.queryByText("Exact zoom")).not.toBeInTheDocument();

    const object = screen.getByTestId("object-block-2");
    const editor = within(object).getByRole("textbox", { name: "body text block" });
    await user.click(editor);
    expect(object).toHaveAttribute("data-text-box-state", "editing");
    await user.keyboard("{Escape}");
    expect(object).toHaveAttribute("data-text-box-state", "passive");
    expect(editor).not.toHaveFocus();
  });

  it("releases a retained text caret on a second Escape so tool hotkeys work", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(editor);
    const originalHtml = editor.innerHTML;
    const caret = document.createRange();
    caret.selectNodeContents(editor);
    caret.collapse(false);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(caret);
    await user.keyboard("{Escape}");
    // Model Safari retaining/reclaiming the typing context after the first
    // Escape has already made the object visually passive.
    editor.focus();
    window.getSelection()!.addRange(caret);
    await user.keyboard("{Escape}");
    expect(editor).not.toHaveFocus();
    expect(window.getSelection()!.rangeCount).toBe(0);
    await user.keyboard("d");
    expect(screen.getByRole("button", { name: "Draw" })).toHaveAttribute("aria-pressed", "true");
    expect(editor.innerHTML).toBe(originalHtml);
  });

  it("keeps Trash in the file system instead of the note settings panel", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);

    await user.click(screen.getByRole("button", { name: "Actions for Source material & excerpts" }));
    await user.click(screen.getByRole("menuitem", { name: "Move Source material & excerpts to Trash" }));
    await user.click(within(screen.getByRole("region", { name: "Locations" })).getByRole("button", { name: /Trash/ }));

    const fileSystem = await screen.findByRole("region", { name: "File system" });
    expect(within(fileSystem).getByRole("heading", { name: "Trash" })).toBeInTheDocument();
    expect(within(fileSystem).getByRole("gridcell", { name: /Source material & excerpts/ })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Page settings" })).not.toBeInTheDocument();

    await user.click(within(fileSystem).getByRole("button", { name: "Restore Source material & excerpts" }));
    await waitFor(() => expect(within(fileSystem).queryByRole("gridcell", { name: /Source material & excerpts/ })).not.toBeInTheDocument());
    expect(within(fileSystem).getByText("Trash is empty")).toBeInTheDocument();
  });

  it("closes the workspace menu after running an action", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    const menu = await screen.findByRole("button", { name: "Workspace menu" });
    await user.click(menu);
    const menuPopup = screen.getByRole("menu", { name: "Workspace menu" });
    expect(menuPopup.closest(".topbar")).toBe(menu.closest(".topbar"));
    expect(menu.closest(".topbar")).toHaveClass("is-menu-open");
    await user.click(screen.getByRole("menuitem", { name: "Dashboard" }));
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Export workspace" })).not.toBeInTheDocument();
  });

  it("opens the standalone file picker from the workspace menu", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const materialInput = await screen.findByLabelText("Workspace material file input");
    const openPicker = vi.spyOn(materialInput, "click");

    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    await user.click(screen.getByRole("menuitem", { name: "Import material" }));

    expect(openPicker).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Workspace menu" })).toHaveAttribute("aria-expanded", "false");
    await user.upload(materialInput, new File(["standalone source"], "source.txt", { type: "text/plain" }));
    expect(await screen.findByText("1 file added to Imported Material")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: /How should this material be used/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    await user.click(screen.getByRole("menuitem", { name: "File system" }));
    await user.click(within(screen.getByRole("complementary", { name: "File locations" })).getByRole("button", { name: /Imported Material/ }));
    expect(await screen.findByRole("gridcell", { name: "source.txt" })).toBeInTheDocument();
  });

  it("opens the workspace menu on mouse hover and closes after leaving its shared surface", async () => {
    render(<Workspace />);
    const menuButton = await screen.findByRole("button", { name: "Workspace menu" });
    const topbar = menuButton.closest(".topbar")!;
    expect(topbar.querySelector(".topbar-surface")).toBeInTheDocument();

    fireEvent.mouseEnter(topbar);
    expect(menuButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menu", { name: "Workspace menu" })).toBeInTheDocument();

    fireEvent.mouseLeave(topbar);
    await waitFor(() => expect(menuButton).toHaveAttribute("aria-expanded", "false"));
    expect(screen.queryByRole("menu", { name: "Workspace menu" })).not.toBeInTheDocument();
  });

  it("keeps utility controls clickable while the workspace menu is expanded", async () => {
    render(<Workspace />);
    const menuButton = await screen.findByRole("button", { name: "Workspace menu" });
    const topbar = menuButton.closest(".topbar")!;

    fireEvent.mouseEnter(topbar);
    const helpButton = screen.getByRole("button", { name: "Help" });
    fireEvent.pointerDown(helpButton, { pointerType: "mouse" });

    expect(menuButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menu", { name: "Workspace menu" })).toBeInTheDocument();

    fireEvent.click(helpButton);
    expect(screen.getByRole("dialog", { name: "Work locally, link deeply." })).toBeInTheDocument();
  });

  it("closes the workspace menu when Page settings opens", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    const menuButton = await screen.findByRole("button", { name: "Workspace menu" });
    const topbar = menuButton.closest(".topbar")!;

    fireEvent.mouseEnter(topbar);
    expect(screen.getByRole("menu", { name: "Workspace menu" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Page settings" }));

    await waitFor(() => expect(menuButton).toHaveAttribute("aria-expanded", "false"));
    expect(screen.queryByRole("menu", { name: "Workspace menu" })).not.toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Page settings" })).toBeInTheDocument();
  });

  it("opens application settings separately from Page settings and contains focus without clearing selection", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const selectedObject = screen.getByTestId("object-block-2");
    fireEvent.pointerDown(selectedObject, { clientX: 240, clientY: 250 });
    await waitFor(() => expect(selectedObject).toHaveClass("selected"));

    const menuButton = screen.getByRole("button", { name: "Workspace menu" });
    await user.click(menuButton);
    const applicationSettings = screen.getByRole("button", { name: "Application settings" });
    const pageSettings = screen.getByRole("button", { name: "Page settings" });
    expect(applicationSettings).not.toBe(pageSettings);
    await user.click(applicationSettings);

    const dialog = await screen.findByRole("dialog", { name: "Settings" });
    expect(screen.queryByRole("menu", { name: "Workspace menu" })).not.toBeInTheDocument();
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAttribute("id", "application-settings-dialog");
    expect(dialog).toHaveClass("application-settings-modal", "ui-chrome");
    const stableDialogClassName = dialog.className;
    expect(within(dialog).getByRole("tab", { name: "Interface" })).toHaveAttribute("aria-controls", "settings-panel-interface");
    expect(within(dialog).getByRole("tab", { name: "Toolbar" })).toHaveAttribute("aria-controls", "settings-panel-toolbar");
    const sizePreviews = dialog.querySelectorAll(".application-settings-size-preview");
    expect(sizePreviews).toHaveLength(3);
    for (const preview of sizePreviews) {
      expect(preview.querySelectorAll(".application-settings-size-preview-rail i")).toHaveLength(4);
      expect(preview.querySelectorAll(".application-settings-size-preview-row")).toHaveLength(3);
      expect(preview.querySelectorAll(".application-settings-size-preview-row i")).toHaveLength(3);
      expect(preview.querySelectorAll(".application-settings-size-preview-row b")).toHaveLength(3);
    }
    for (const category of ["Editor", "Canvas", "Storage", "Shortcuts"]) {
      expect(within(dialog).queryByRole("tab", { name: category })).not.toBeInTheDocument();
    }
    expect(within(dialog).getByRole("switch", { name: "Dark mode" })).not.toBeChecked();
    await waitFor(() => expect(within(dialog).getByRole("radio", { name: /Standard/ })).toHaveFocus());

    await user.click(within(dialog).getByRole("tab", { name: "Toolbar" }));
    expect(dialog.className).toBe(stableDialogClassName);
    await user.click(within(dialog).getByRole("tab", { name: "Interface" }));
    expect(dialog.className).toBe(stableDialogClassName);

    const closeButton = within(dialog).getByRole("button", { name: "Close application settings" });
    closeButton.focus();
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(within(dialog).getByRole("switch", { name: "Dark mode" })).toHaveFocus();
    await user.keyboard("{Tab}");
    expect(closeButton).toHaveFocus();
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument());
    await waitFor(() => expect(menuButton).toHaveFocus());
    expect(selectedObject).toHaveClass("selected");
    expect(screen.getByRole("button", { name: "Page settings" })).toBeInTheDocument();
  });

  it("applies interface settings immediately and persists UI size and dark mode across reloads", async () => {
    const user = userEvent.setup();
    const view = render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });
    const shell = screen.getByRole("main");
    expect(shell).toHaveAttribute("data-ui-size", "standard");

    const menuButton = screen.getByRole("button", { name: "Workspace menu" });
    await user.click(menuButton);
    await user.click(screen.getByRole("button", { name: "Application settings" }));
    const dialog = await screen.findByRole("dialog", { name: "Settings" });
    await user.click(within(dialog).getByRole("radio", { name: /Compact/ }));
    await user.click(within(dialog).getByRole("switch", { name: "Dark mode" }));
    expect(shell).toHaveAttribute("data-ui-size", "compact");
    expect(shell).toHaveAttribute("data-theme", "dark");
    expect(window.localStorage.getItem(UI_SIZE_STORAGE_KEY)).toBe("compact");
    expect(window.localStorage.getItem(COLOR_THEME_STORAGE_KEY)).toBe("dark");
    expect(screen.getByText("Adjust the size of application controls, icons, and interface text.")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Close application settings" }));
    await waitFor(() => expect(menuButton).toHaveFocus());
    view.unmount();
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });
    await waitFor(() => {
      expect(screen.getByRole("main")).toHaveAttribute("data-ui-size", "compact");
      expect(screen.getByRole("main")).toHaveAttribute("data-theme", "dark");
    });
    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    await user.click(screen.getByRole("button", { name: "Application settings" }));
    const reloadedDialog = await screen.findByRole("dialog", { name: "Settings" });
    expect(within(reloadedDialog).getByRole("radio", { name: /Compact/ })).toHaveAttribute("aria-checked", "true");
    expect(within(reloadedDialog).getByRole("radio", { name: /Standard/ })).toHaveAttribute("aria-checked", "false");
    expect(within(reloadedDialog).getByRole("switch", { name: "Dark mode" })).toBeChecked();
  });

  it("uses a dark sheet only for native pages while imported page surfaces retain their source treatment", async () => {
    window.localStorage.setItem(COLOR_THEME_STORAGE_KEY, "dark");
    const user = userEvent.setup();
    const nativeView = render(<Workspace />);
    await openSystemNote(user);
    expect(screen.getByTestId("note-stage")).toHaveClass("dark-page");
    await user.click(screen.getByRole("tab", { name: "Pages" }));
    expect(document.querySelector(".page-thumbnail-wrap.active .page-thumbnail")).toHaveClass("dark-page");
    expect(document.querySelector(".filmstrip-page.active .filmstrip-preview")).toHaveClass("dark-page");

    nativeView.unmount();
    const workspace = structuredClone(starterWorkspace);
    const importedPage = workspace.notes.find((note) => note.id === "systems-note")!.pages[0];
    importedPage.backgroundAssetId = "paper-template";
    importedPage.backgroundMime = "application/pdf";
    await workspaceStorage.saveWorkspace(workspace);

    render(<Workspace />);
    await openSystemNote(user);
    expect(screen.getByTestId("note-stage")).not.toHaveClass("dark-page");
    await user.click(screen.getByRole("tab", { name: "Pages" }));
    expect(document.querySelector(".page-thumbnail-wrap.active .page-thumbnail")).not.toHaveClass("dark-page");
    expect(document.querySelector(".filmstrip-page.active .filmstrip-preview")).not.toHaveClass("dark-page");
  });

  it("configures and persists independent full and shortened toolbar controls", async () => {
    const user = userEvent.setup();
    const view = render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);

    const toolbar = screen.getByRole("region", { name: "Formatting toolbar" });
    expect(toolbar).not.toHaveClass("is-collapsed");
    expect(within(toolbar).getByRole("button", { name: "Redo" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Application settings" }));
    const dialog = await screen.findByRole("dialog", { name: "Settings" });
    const interfaceTab = within(dialog).getByRole("tab", { name: "Interface" });
    interfaceTab.focus();
    await user.keyboard("{ArrowDown}");
    const toolbarTab = within(dialog).getByRole("tab", { name: "Toolbar" });
    await waitFor(() => expect(toolbarTab).toHaveAttribute("aria-selected", "true"));
    await waitFor(() => expect(toolbarTab).toHaveFocus());
    expect(within(dialog).getByText(/move handle and state switch are always shown/i)).toBeInTheDocument();

    const fullStateTab = within(dialog).getByRole("tab", { name: /Full toolbar/ });
    expect(fullStateTab).toHaveAttribute("aria-selected", "true");
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(14);
    const fullPreview = within(dialog).getByRole("group", { name: "Full toolbar preview" });
    expect(fullPreview).toHaveAttribute("data-toolbar-state", "full");
    expect([...fullPreview.querySelectorAll("[data-control-id]")].map((node) => node.getAttribute("data-control-id"))).toEqual(TOOLBAR_CONTROLS.map((control) => control.id));
    expect(fullPreview.querySelectorAll(".command-divider")).toHaveLength(2);
    expect(fullPreview.querySelector('[data-preview-control="state"]')).toHaveAttribute("data-toolbar-state-icon", "collapse");
    expect([...fullPreview.querySelectorAll("button, input, select")].every((control) => control.getAttribute("tabindex") === "-1")).toBe(true);
    expect(fullPreview.querySelector('[data-control-id="redo"]')).toBeInTheDocument();
    expect(fullPreview.querySelector('[data-control-id="textAlign"]')).toBeInTheDocument();
    expect(within(dialog).getByRole("checkbox", { name: "Text alignment in full toolbar" })).toBeChecked();
    const fullRedo = within(dialog).getByRole("checkbox", { name: "Redo in full toolbar" });
    await user.click(fullRedo.closest("label")!);
    expect(fullRedo).not.toBeChecked();
    expect(fullPreview.querySelector('[data-control-id="redo"]')).not.toBeInTheDocument();
    expect(within(toolbar).queryByRole("button", { name: "Redo" })).not.toBeInTheDocument();

    fullStateTab.focus();
    await user.keyboard("{ArrowRight}");
    const shortenedStateTab = within(dialog).getByRole("tab", { name: /Shortened toolbar/ });
    expect(shortenedStateTab).toHaveAttribute("aria-selected", "true");
    await waitFor(() => expect(shortenedStateTab).toHaveFocus());
    const shortenedPreview = within(dialog).getByRole("group", { name: "Shortened toolbar preview" });
    expect(shortenedPreview).toHaveAttribute("data-toolbar-state", "shortened");
    expect(shortenedPreview.querySelectorAll("[data-control-id]")).toHaveLength(0);
    expect(shortenedPreview.querySelector('[data-preview-control="state"]')).toHaveAttribute("data-toolbar-state-icon", "expand");
    const shortenedUndo = within(dialog).getByRole("checkbox", { name: "Undo in shortened toolbar" });
    shortenedUndo.focus();
    await user.keyboard(" ");
    expect(shortenedUndo).toBeChecked();
    expect(shortenedUndo).toHaveFocus();
    expect(shortenedPreview.querySelector('[data-control-id="undo"]')).toBeInTheDocument();
    const shortenedBold = within(dialog).getByRole("checkbox", { name: "Bold in shortened toolbar" });
    await user.click(shortenedBold.closest("label")!);
    expect(shortenedBold).toBeChecked();
    expect([...shortenedPreview.querySelectorAll("[data-control-id]")].map((node) => node.getAttribute("data-control-id"))).toEqual(["undo", "bold"]);
    expect(shortenedPreview.querySelectorAll(".command-divider")).toHaveLength(1);
    expect(shortenedPreview.querySelector('[data-control-id="bold"]')).toBeInTheDocument();

    await user.click(fullStateTab);
    const restoredFullPreview = within(dialog).getByRole("group", { name: "Full toolbar preview" });
    expect(restoredFullPreview).toHaveAttribute("data-toolbar-state", "full");
    expect(restoredFullPreview.querySelector('[data-control-id="redo"]')).not.toBeInTheDocument();
    expect(restoredFullPreview.querySelectorAll("[data-control-id]")).toHaveLength(13);
    await user.click(shortenedStateTab);

    const accessibility = await axe.run(dialog, { resultTypes: ["violations"] });
    expect(accessibility.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical")).toEqual([]);

    expect(JSON.parse(window.localStorage.getItem(TOOLBAR_PREFERENCES_STORAGE_KEY) ?? "null")).toMatchObject({
      full: expect.not.arrayContaining(["redo"]),
      shortened: ["undo", "bold"],
    });

    await user.click(within(dialog).getByRole("button", { name: "Close application settings" }));
    await user.click(screen.getByRole("button", { name: "Collapse formatting toolbar" }));
    expect(toolbar).toHaveClass("is-collapsed");
    expect(within(toolbar).getByRole("button", { name: "Undo" })).toBeInTheDocument();
    expect(within(toolbar).getByRole("button", { name: "Bold" })).toBeInTheDocument();
    expect(within(toolbar).queryByRole("button", { name: "Redo" })).not.toBeInTheDocument();
    expect(within(toolbar).getByRole("button", { name: "Move formatting toolbar" })).toBeInTheDocument();
    expect(within(toolbar).getByRole("button", { name: "Expand formatting toolbar" })).toBeInTheDocument();

    view.unmount();
    render(<Workspace />);
    const restoredToolbar = await screen.findByRole("region", { name: "Formatting toolbar" });
    await waitFor(() => expect(within(restoredToolbar).getByRole("button", { name: "Bold" })).toBeInTheDocument());
    expect(within(restoredToolbar).getByRole("button", { name: "Undo" })).toBeInTheDocument();
    await user.click(within(restoredToolbar).getByRole("button", { name: "Expand formatting toolbar" }));
    expect(within(restoredToolbar).queryByRole("button", { name: "Redo" })).not.toBeInTheDocument();
    expect(within(restoredToolbar).getByRole("button", { name: "Bold" })).toBeInTheDocument();
  });

  it("moves the UI size radiogroup with arrow keys and persists the focused choice", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    const menuButton = await screen.findByRole("button", { name: "Workspace menu" });
    await user.click(menuButton);
    await user.click(screen.getByRole("button", { name: "Application settings" }));
    const dialog = await screen.findByRole("dialog", { name: "Settings" });
    const standard = within(dialog).getByRole("radio", { name: /Standard/ });
    const large = within(dialog).getByRole("radio", { name: /Large/ });
    await waitFor(() => expect(standard).toHaveFocus());

    await user.keyboard("{ArrowRight}");

    await waitFor(() => expect(large).toHaveFocus());
    expect(large).toHaveAttribute("aria-checked", "true");
    expect(standard).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("main")).toHaveAttribute("data-ui-size", "large");
    expect(window.localStorage.getItem(UI_SIZE_STORAGE_KEY)).toBe("large");
  });

  it("closes application settings from the backdrop and returns focus to the hamburger", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    const menuButton = await screen.findByRole("button", { name: "Workspace menu" });
    await user.click(menuButton);
    await user.click(screen.getByRole("button", { name: "Application settings" }));
    await screen.findByRole("dialog", { name: "Settings" });
    const backdrop = document.querySelector<HTMLElement>(".application-settings-backdrop");
    expect(backdrop).not.toBeNull();
    fireEvent.mouseDown(backdrop!);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument());
    await waitFor(() => expect(menuButton).toHaveFocus());
  });

  it("requires confirmation before replacing the workspace and its attachments", async () => {
    await workspaceStorage.saveWorkspace(starterWorkspace);
    await workspaceStorage.putAttachment({ id: "asset-before-reset", blob: new Blob(["local file"], { type: "text/plain" }), name: "local.txt" });
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });

    const menuButton = screen.getByRole("button", { name: "Workspace menu" });
    await user.click(menuButton);
    await user.click(screen.getByRole("menuitem", { name: "Clear workspace…" }));
    const dialog = screen.getByRole("dialog", { name: "Clear this workspace?" });
    expect(dialog).toHaveTextContent("This cannot be undone");
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus());
    expect((await workspaceStorage.loadWorkspace(starterWorkspace)).workspace.id).toBe(starterWorkspace.id);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Clear this workspace?" })).not.toBeInTheDocument();
    await waitFor(() => expect(menuButton).toHaveFocus());
    expect((await workspaceStorage.listAttachments()).map((attachment) => attachment.id)).toContain("asset-before-reset");

    await user.click(menuButton);
    await user.click(screen.getByRole("menuitem", { name: "Clear workspace…" }));
    await user.click(screen.getByRole("button", { name: "Clear workspace" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Clear this workspace?" })).not.toBeInTheDocument());
    expect(await screen.findByText("Fresh workspace created")).toBeInTheDocument();

    const loaded = await workspaceStorage.loadWorkspace(starterWorkspace);
    expect(loaded.source).toBe("indexeddb");
    expect(loaded.workspace.id).not.toBe(starterWorkspace.id);
    expect(loaded.workspace.folders).toHaveLength(2);
    expect(loaded.workspace.notes.map((note) => note.title)).toEqual(["Untitled note"]);
    expect(loaded.workspace).toMatchObject({ files: [], notebookTemplates: [], templateLayouts: [], links: [], trash: [] });
    expect(await workspaceStorage.listAttachments()).toEqual([]);
  });

  it("lets an in-flight autosave finish before the fresh workspace replacement", async () => {
    await workspaceStorage.saveWorkspace(starterWorkspace);
    const originalSave = workspaceStorage.saveWorkspace.bind(workspaceStorage);
    let releaseSave!: () => void;
    const delayedSave = new Promise<void>((resolve) => { releaseSave = resolve; });
    const saveSpy = vi.spyOn(workspaceStorage, "saveWorkspace").mockImplementationOnce(async (document) => {
      await delayedSave;
      await originalSave(document);
    });

    try {
      const user = userEvent.setup();
      render(<Workspace />);
      await screen.findByRole("heading", { name: "Welcome back.", level: 1 });
      await waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(1));

      await user.click(screen.getByRole("button", { name: "Workspace menu" }));
      await user.click(screen.getByRole("menuitem", { name: "Clear workspace…" }));
      await user.click(screen.getByRole("button", { name: "Clear workspace" }));
      expect(screen.getByRole("button", { name: "Clearing…" })).toBeDisabled();

      releaseSave();
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Clear this workspace?" })).not.toBeInTheDocument());
      const loaded = await workspaceStorage.loadWorkspace(starterWorkspace);
      expect(loaded.workspace.id).not.toBe(starterWorkspace.id);
      expect(loaded.workspace.notes.map((note) => note.title)).toEqual(["Untitled note"]);
    } finally {
      saveSpy.mockRestore();
      releaseSave();
    }
  });

  it("starts with the workspace sheet auto-hidden and keeps its reveal behavior after a reload", async () => {
    const user = userEvent.setup();
    const view = render(<Workspace />);
    const location = await screen.findByRole("navigation", { name: "Current location" });
    const sheet = screen.getByRole("complementary", { name: "Workspace" });
    expect(sheet).toHaveClass("is-autohide");
    expect(sheet).not.toHaveClass("is-proximity-visible");
    fireEvent.click(location);
    expect(sheet).toBeInTheDocument();
    fireEvent.pointerMove(document, { clientX: 48, clientY: 240 });
    expect(sheet).toHaveClass("is-proximity-visible");
    view.unmount();
    render(<Workspace />);
    const reloadedLocation = await screen.findByRole("navigation", { name: "Current location" });
    expect(screen.getByRole("complementary", { name: "Workspace" })).toHaveClass("is-autohide");
    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    expect(screen.getByRole("menu", { name: "Workspace menu" })).toBeInTheDocument();
    fireEvent.pointerDown(reloadedLocation);
    await waitFor(() => expect(screen.queryByRole("menu", { name: "Workspace menu" })).not.toBeInTheDocument());
  });

  it("stores wrapping per page through Page Settings and ignores the retired global preference", async () => {
    window.localStorage.setItem("lattice:rectangular-text-wrap", "true");
    const user = userEvent.setup();
    const view = render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await user.click(screen.getByRole("button", { name: "Page settings" }));
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    const setting = screen.getByRole("checkbox", { name: /Wrap text around images/ });
    expect(setting).not.toBeChecked();
    expect(window.localStorage.getItem("lattice:rectangular-text-wrap")).toBe("true");
    await user.click(setting);
    expect(setting).toBeChecked();

    await user.click(screen.getByRole("button", { name: "Next notebook page" }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: /Wrap text around images/ })).not.toBeChecked());
    await user.click(screen.getByRole("button", { name: "Previous notebook page" }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: /Wrap text around images/ })).toBeChecked());

    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    expect(screen.queryByRole("menuitemcheckbox")).not.toBeInTheDocument();
    view.unmount();
    window.localStorage.removeItem("lattice:rectangular-text-wrap");
  });

  it("enables continuous scrolling with distinct page sheets from Page Properties", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await user.click(screen.getByRole("tab", { name: "Properties" }));

    const setting = screen.getByRole("checkbox", { name: /Infinite scroll through pages/ });
    expect(setting).not.toBeChecked();
    expect(document.querySelector(".continuous-pages-wrap")).not.toBeInTheDocument();

    await user.click(setting);
    expect(setting).toBeChecked();
    expect(document.querySelectorAll(".continuous-page-wrap")).toHaveLength(3);
    expect(document.querySelectorAll(".continuous-page-stage")).toHaveLength(3);
    expect(screen.getByTestId("note-stage")).toHaveAccessibleName("Working premise, current page");

    fireEvent.pointerDown(screen.getByTestId("continuous-page-systems-2"));
    await waitFor(() => expect(screen.getByTestId("note-stage")).toHaveAccessibleName("Interaction model, current page"));
    expect(setting).toBeChecked();
    expect(screen.getByTestId("filmstrip-page-systems-2")).toHaveAttribute("aria-current", "page");

    await user.click(setting);
    expect(document.querySelector(".continuous-pages-wrap")).not.toBeInTheDocument();
    expect(document.querySelector(".canvas-wrap")).toBeInTheDocument();
  });

  it("creates one new page from a deliberate overscroll burst at the end", async () => {
    const workspace = structuredClone(starterWorkspace);
    const sourcePage = workspace.notes.find((note) => note.id === "systems-note")!.pages.at(-1)!;
    sourcePage.backgroundAssetId = "continuous-page-template";
    sourcePage.backgroundMime = "application/pdf";
    sourcePage.backgroundPageNumber = 4;
    sourcePage.notebookTemplateId = "continuous-template";
    sourcePage.templateContentReset = true;
    sourcePage.wrapTextAroundImages = true;
    sourcePage.blocks[1].fontFamily = "Georgia";
    sourcePage.blocks[1].fontSize = 19;
    sourcePage.blocks[1].lineHeight = 1.8;
    await workspaceStorage.saveWorkspace(workspace);

    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    await user.click(screen.getByRole("checkbox", { name: /Infinite scroll through pages/ }));

    const scroller = document.querySelector<HTMLElement>(".notebook-scroll")!;
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 3000 },
      clientHeight: { configurable: true, value: 800 },
      scrollTop: { configurable: true, writable: true, value: 2200 },
    });
    const indicator = screen.getByTestId("continuous-page-pull-indicator");
    expect(document.querySelectorAll(".continuous-page-wrap")).toHaveLength(3);

    fireEvent.wheel(scroller, { deltaY: 120, deltaMode: 0 });
    expect(indicator).toHaveClass("is-visible");
    expect(indicator).toHaveTextContent("Keep scrolling to add a page");
    fireEvent.wheel(scroller, { deltaY: 120, deltaMode: 0 });
    await waitFor(() => expect(document.querySelectorAll(".continuous-page-wrap")).toHaveLength(4));
    expect(screen.getByTestId("note-stage")).toHaveClass("template-grid");
    expect(screen.getByRole("button", { name: "Remove custom template" })).toBeInTheDocument();
    const generatedBody = screen.getByTestId("note-stage").querySelector<HTMLElement>(".note-block.kind-body")!;
    expect(generatedBody).toHaveStyle({ left: "82px", top: "175px", width: "640px", height: "210px" });
    expect(generatedBody.style.fontFamily).toContain("Georgia");
    expect(generatedBody.style.fontSize).toBe("19px");
    expect(generatedBody.style.lineHeight).toBe("1.8");
    expect(generatedBody.querySelector(".rich-editor")).toHaveTextContent("");
    expect(indicator).toHaveClass("is-created");
    expect(indicator).toHaveTextContent("New page added");
    fireEvent.wheel(scroller, { deltaY: 140, deltaMode: 0 });
    fireEvent.wheel(scroller, { deltaY: 140, deltaMode: 0 });
    expect(document.querySelectorAll(".continuous-page-wrap")).toHaveLength(4);
    await new Promise((resolve) => window.setTimeout(resolve, 940));
    expect(indicator).not.toHaveClass("is-visible");
    expect(indicator).toHaveTextContent("New page added");
    fireEvent.wheel(scroller, { deltaY: 120, deltaMode: 0 });
    fireEvent.wheel(scroller, { deltaY: 120, deltaMode: 0 });
    await waitFor(() => expect(document.querySelectorAll(".continuous-page-wrap")).toHaveLength(5));
  });

  it("ignores the inertial tail of a flick that began above the document end", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    await user.click(screen.getByRole("checkbox", { name: /Infinite scroll through pages/ }));

    const scroller = document.querySelector<HTMLElement>(".notebook-scroll")!;
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 3000 },
      clientHeight: { configurable: true, value: 800 },
      scrollTop: { configurable: true, writable: true, value: 1800 },
    });

    fireEvent.wheel(scroller, { deltaY: 600, deltaMode: 0 });
    scroller.scrollTop = 2200;
    fireEvent.wheel(scroller, { deltaY: 140, deltaMode: 0 });
    fireEvent.wheel(scroller, { deltaY: 140, deltaMode: 0 });
    fireEvent.wheel(scroller, { deltaY: 140, deltaMode: 0 });
    expect(document.querySelectorAll(".continuous-page-wrap")).toHaveLength(3);
    expect(screen.getByTestId("continuous-page-pull-indicator")).not.toHaveClass("is-visible");

    await new Promise((resolve) => window.setTimeout(resolve, CONTINUOUS_BOTTOM_ARM_DELAY_FOR_TEST));
    fireEvent.wheel(scroller, { deltaY: 120, deltaMode: 0 });
    fireEvent.wheel(scroller, { deltaY: 120, deltaMode: 0 });
    fireEvent.wheel(scroller, { deltaY: 120, deltaMode: 0 });
    await waitFor(() => expect(document.querySelectorAll(".continuous-page-wrap")).toHaveLength(4));
  });

  it("recognizes renewed overscroll acceleration before the scrollbar fades", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    await user.click(screen.getByRole("checkbox", { name: /Infinite scroll through pages/ }));

    const scroller = document.querySelector<HTMLElement>(".notebook-scroll")!;
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 3000 },
      clientHeight: { configurable: true, value: 800 },
      scrollTop: { configurable: true, writable: true, value: 1800 },
    });

    fireEvent.wheel(scroller, { deltaY: 20, deltaMode: 0 });
    scroller.scrollTop = 2200;
    for (const deltaY of [40, 80, 140, 100, 60, 40, 24, 12]) fireEvent.wheel(scroller, { deltaY, deltaMode: 0 });
    expect(document.querySelectorAll(".continuous-page-wrap")).toHaveLength(3);

    // A fresh touchpad gesture ramps upward even while the old scrollbar is
    // still visible; the decaying inertial tail above never does.
    for (const deltaY of [120, 120]) fireEvent.wheel(scroller, { deltaY, deltaMode: 0 });
    await waitFor(() => expect(document.querySelectorAll(".continuous-page-wrap")).toHaveLength(4));
    expect(screen.getByTestId("continuous-page-pull-indicator")).toHaveTextContent("New page added");
  });

  it("exports every notebook page through the PDF control in Page Properties", async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, "print").mockImplementation(() => {
      const exportRoot = document.querySelector(".note-pdf-export");
      expect(exportRoot).toBeInTheDocument();
      expect(exportRoot?.querySelectorAll(".note-pdf-page")).toHaveLength(3);
      expect(exportRoot?.querySelectorAll(".note-pdf-page .rich-editor").length).toBeGreaterThan(0);
    });
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    await user.click(screen.getByRole("tab", { name: "Properties" }));

    const exportSection = screen.getByRole("region", { name: "Export note" });
    expect(within(exportSection).getByText(/one PDF page for each notebook page/i)).toBeInTheDocument();
    await user.click(within(exportSection).getByRole("button", { name: "Export note as PDF" }));

    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    expect(screen.getByTestId("note-stage")).toBeInTheDocument();
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 1 of 3");
    print.mockRestore();
  });

  it("applies font family, font size, and line spacing to the active text box", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    expect(screen.getByRole("combobox", { name: "Font" })).toBeDisabled();
    expect(screen.getByRole("spinbutton", { name: "Font size" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Line spacing" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bold" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bulleted list" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Numbered list" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Align left" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Align center" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Align right" })).toBeDisabled();
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(editor);
    expect(screen.getByRole("combobox", { name: "Font" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Bold" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Align left" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Align right" }));
    expect(editor.closest<HTMLElement>(".note-block")!).toHaveStyle({ textAlign: "right" });
    expect(screen.getByRole("button", { name: "Align right" })).toHaveAttribute("aria-pressed", "true");
    const initialLineSpacing = screen.getByRole("combobox", { name: "Line spacing" });
    expect(within(initialLineSpacing).getAllByRole("option").map((option) => [option.textContent, option.getAttribute("value")])).toEqual([
      ["Custom · 1.65", "1.65"],
      ["Tight", "1.3"],
      ["Normal", "1.55"],
      ["Relaxed", "1.85"],
      ["Airy", "2.15"],
    ]);
    expect(screen.getByRole("button", { name: "Bulleted list" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Numbered list" })).toBeEnabled();
    await user.selectOptions(screen.getByRole("combobox", { name: "Font" }), "Georgia");
    const initialFontSize = screen.getByRole("spinbutton", { name: "Font size" });
    fireEvent.change(initialFontSize, { target: { value: "32" } });
    fireEvent.blur(initialFontSize);
    await user.selectOptions(initialLineSpacing, "2.15");
    const range = document.createRange();
    range.selectNodeContents(editor);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    await user.click(screen.getByRole("button", { name: "Highlight" }));
    expect(screen.getByRole("button", { name: "Highlight" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.change(document.querySelector<HTMLInputElement>(".color-control input")!, { target: { value: "#123456" } });
    const hasCustomColor = (element: HTMLElement) => [...element.querySelectorAll<HTMLElement>("[style]")]
      .some((item) => item.style.color === "rgb(18, 52, 86)" || item.style.color === "#123456");
    const block = editor.closest<HTMLElement>(".note-block")!;
    expect(block.style.fontFamily).toContain("Georgia");
    expect(block.style.fontSize).toBe("32px");
    expect(block.style.lineHeight).toBe("2.15");
    expect(editor.querySelector('[style*="background-color"]')).not.toBeNull();
    expect(hasCustomColor(editor)).toBe(true);

    await user.click(screen.getByRole("button", { name: "Next notebook page" }));
    const nextEditor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(nextEditor);
    const font = screen.getByRole("combobox", { name: "Font" });
    const fontSize = screen.getByRole("spinbutton", { name: "Font size" });
    const lineSpacing = screen.getByRole("combobox", { name: "Line spacing" });
    expect(font).toHaveValue("Inter");
    expect(fontSize).toHaveValue(24);
    expect(lineSpacing).toHaveValue("1.65");
    await user.selectOptions(font, "Source Serif 4");
    fireEvent.change(fontSize, { target: { value: "20" } });
    fireEvent.blur(fontSize);
    await user.selectOptions(lineSpacing, "1.3");
    expect(nextEditor.closest<HTMLElement>(".note-block")!.style.fontFamily).toContain("Source Serif 4");
    expect(nextEditor.closest<HTMLElement>(".note-block")!.style.fontSize).toBe("20px");
    expect(nextEditor.closest<HTMLElement>(".note-block")!.style.lineHeight).toBe("1.3");
    expect(screen.getByRole("button", { name: "Align left" })).toHaveAttribute("aria-pressed", "true");
    expect(nextEditor.querySelector('[style*="background-color"]')).toBeNull();
    expect(hasCustomColor(nextEditor)).toBe(false);

    await user.click(screen.getByRole("button", { name: "Previous notebook page" }));
    const restoredEditor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(restoredEditor);
    expect(screen.getByRole("combobox", { name: "Font" })).toHaveValue("Georgia");
    expect(screen.getByRole("spinbutton", { name: "Font size" })).toHaveValue(32);
    expect(screen.getByRole("combobox", { name: "Line spacing" })).toHaveValue("2.15");
    expect(restoredEditor.closest<HTMLElement>(".note-block")!.style.fontFamily).toContain("Georgia");
    expect(restoredEditor.closest<HTMLElement>(".note-block")!.style.fontSize).toBe("32px");
    expect(restoredEditor.closest<HTMLElement>(".note-block")!.style.lineHeight).toBe("2.15");
    expect(restoredEditor.closest<HTMLElement>(".note-block")!).toHaveStyle({ textAlign: "right" });
    expect(restoredEditor.querySelector('[style*="background-color"]')).not.toBeNull();
    expect(hasCustomColor(restoredEditor)).toBe(true);
  });

  it("reveals notebook controls only when the pointer approaches each control", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const workspace = document.querySelector<HTMLElement>(".note-workspace")!;
    const sheet = screen.getByRole("complementary", { name: "Workspace" });
    const tools = screen.getByLabelText("Note tools");
    const pages = screen.getByLabelText("Notebook pages");
    vi.spyOn(tools, "getBoundingClientRect").mockReturnValue({ left: 400, right: 800, top: 700, bottom: 770, width: 400, height: 70, x: 400, y: 700, toJSON: () => ({}) });
    vi.spyOn(pages, "getBoundingClientRect").mockReturnValue({ left: 20, right: 800, top: 560, bottom: 680, width: 780, height: 120, x: 20, y: 560, toJSON: () => ({}) });
    vi.spyOn(pages.querySelector<HTMLElement>(".filmstrip-pages")!, "getBoundingClientRect").mockReturnValue({ left: 20, right: 250, top: 560, bottom: 680, width: 230, height: 120, x: 20, y: 560, toJSON: () => ({}) });
    vi.spyOn(pages.querySelector<HTMLElement>(".filmstrip-navigation")!, "getBoundingClientRect").mockReturnValue({ left: 258, right: 360, top: 560, bottom: 680, width: 102, height: 120, x: 258, y: 560, toJSON: () => ({}) });

    fireEvent.pointerMove(workspace, { clientX: 200, clientY: 200 });
    expect(sheet).not.toHaveClass("is-proximity-visible");
    expect(tools).not.toHaveClass("is-proximity-visible");
    expect(pages).not.toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(workspace, { clientX: 420, clientY: 620 });
    expect(pages).not.toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(workspace, { clientX: 300, clientY: 620 });
    expect(pages).toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(workspace, { clientX: 700, clientY: 620 });
    expect(pages).not.toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(workspace, { clientX: 300, clientY: 620 });
    expect(pages).toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(document, { clientX: 370, clientY: 620 });
    expect(pages).not.toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(workspace, { clientX: 300, clientY: 620 });
    expect(pages).toHaveClass("is-proximity-visible");
    expect(tools).not.toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(workspace, { clientX: 600, clientY: 650 });
    expect(tools).toHaveClass("is-proximity-visible");
    expect(pages).not.toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(document, { clientX: 56, clientY: 240 });
    expect(sheet).not.toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(document, { clientX: 48, clientY: 240 });
    expect(sheet).toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(document, { clientX: 700, clientY: 240 });
    expect(sheet).not.toHaveClass("is-proximity-visible");
    fireEvent.pointerLeave(workspace);
    expect(tools).not.toHaveClass("is-proximity-visible");
    expect(pages).not.toHaveClass("is-proximity-visible");
  });

  it("auto-hides and immediately reveals the sidebar on the dashboard", async () => {
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });
    const sheet = screen.getByRole("complementary", { name: "Workspace" });
    expect(sheet).toHaveClass("is-autohide");
    expect(sheet).not.toHaveClass("is-proximity-visible");
    vi.spyOn(sheet, "getBoundingClientRect").mockReturnValue({ left: 18, right: 318, top: 20, bottom: 760, width: 300, height: 740, x: 18, y: 20, toJSON: () => ({}) });

    fireEvent.pointerMove(document, { clientX: 700, clientY: 240 });
    expect(sheet).not.toHaveClass("is-proximity-visible");
    act(() => {
      fireEvent.pointerMove(document, { clientX: 48, clientY: 240 });
      fireEvent.pointerMove(document, { clientX: 120, clientY: 240 });
    });
    expect(sheet).toHaveClass("is-proximity-visible");
  });

  it("reveals the Workspace sheet through the left-edge sensor", async () => {
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });
    const sheet = screen.getByRole("complementary", { name: "Workspace" });
    fireEvent.pointerDown(screen.getByTestId("workspace-sheet-reveal-zone"));
    expect(sheet).toHaveClass("is-proximity-visible");
    expect(screen.queryByTestId("workspace-sheet-reveal-zone")).not.toBeInTheDocument();
    fireEvent.pointerLeave(sheet);
    expect(sheet).not.toHaveClass("is-proximity-visible");
    expect(screen.getByTestId("workspace-sheet-reveal-zone")).toBeInTheDocument();
  });

  it("reveals an auto-hidden Workspace sheet from Show and hides it again when work resumes", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });
    const sheet = screen.getByRole("complementary", { name: "Workspace" });
    expect(sheet).toHaveClass("is-autohide");

    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    await user.click(screen.getByRole("menuitem", { name: "Show workspace sheet" }));
    await waitFor(() => expect(sheet).toHaveClass("is-proximity-visible"));
    fireEvent.pointerMove(document, { clientX: 700, clientY: 240 });
    fireEvent.click(document.body);
    expect(sheet).toBeInTheDocument();
    expect(sheet).toHaveClass("is-autohide");
    expect(sheet).not.toHaveClass("is-proximity-visible");

    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    expect(screen.getByRole("menuitem", { name: "Show workspace sheet" })).toBeInTheDocument();
  });

  it("auto-hides and edge-reveals the Workspace sheet on canvases too", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await user.dblClick(screen.getByTestId("note-capture-note"));
    const sheet = screen.getByRole("complementary", { name: "Workspace" });
    expect(sheet).toHaveClass("is-autohide");
    fireEvent.pointerMove(document, { clientX: 700, clientY: 240 });
    expect(sheet).not.toHaveClass("is-proximity-visible");
    fireEvent.pointerMove(document, { clientX: 48, clientY: 240 });
    expect(sheet).toHaveClass("is-proximity-visible");
  });

  it("grows a text box when toolbar line spacing makes unchanged text overflow", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(editor);
    const object = editor.closest<HTMLElement>(".note-block")!;
    const originalHeight = Number.parseFloat(object.style.height);
    const originalHtml = editor.innerHTML;
    Object.defineProperty(editor, "clientHeight", { configurable: true, get: () => Number.parseFloat(object.style.height) });
    Object.defineProperty(editor, "scrollHeight", { configurable: true, value: originalHeight + 120 });
    await user.selectOptions(screen.getByRole("combobox", { name: "Line spacing" }), "1.85");
    await waitFor(() => expect(Number.parseFloat(object.style.height)).toBeGreaterThanOrEqual(originalHeight + 120));
    expect(object.style.lineHeight).toBe("1.85");
    expect(editor.innerHTML).toBe(originalHtml);
  });

  it("applies a font size only to the selected text, including a whole-editor selection", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    fireEvent.focus(editor);
    const originalText = editor.textContent;
    const range = document.createRange();
    range.selectNodeContents(editor);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    const size = screen.getByRole("spinbutton", { name: "Font size" });
    fireEvent.change(size, { target: { value: "32" } });
    fireEvent.blur(size);
    await waitFor(() => expect(editor.querySelector<HTMLElement>('[style*="font-size"]')?.style.fontSize).toBe("32px"));
    expect(editor.closest<HTMLElement>(".note-block")?.style.fontSize).not.toBe("32px");
    expect(editor.textContent).toBe(originalText);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(editor.querySelector('[style*="font-size"]')).toBeNull());
    await waitFor(() => expect(size).toHaveValue(24));
  });

  it("keeps a partial text selection scoped when changing its font size", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(editor);
    editor.innerHTML = "<div>Alpha Beta Gamma</div>";
    fireEvent.input(editor);
    const text = editor.querySelector("div")!.firstChild!;
    const range = document.createRange();
    range.setStart(text, 6);
    range.setEnd(text, 10);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));

    const size = screen.getByRole("spinbutton", { name: "Font size" });
    fireEvent.focus(size);
    fireEvent.change(size, { target: { value: "32" } });
    fireEvent.blur(size);

    await waitFor(() => expect(editor.querySelector<HTMLElement>('[style*="font-size"]')?.style.fontSize).toBe("32px"));
    const styledText = editor.querySelector<HTMLElement>('[style*="font-size"]')!;
    expect(styledText).toHaveTextContent("Beta");
    expect(styledText.textContent).toBe("Beta");
    expect(editor.textContent).toBe("Alpha Beta Gamma");
    expect(editor.closest<HTMLElement>(".note-block")?.style.fontSize).not.toBe("32px");
  });

  it("keeps repeated partial, whole-line, and partial font-size edits selection-scoped", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(editor);
    editor.innerHTML = "<ol><li>Alpha Beta Gamma</li><li>Following point</li></ol>";
    fireEvent.input(editor);
    const selection = window.getSelection()!;
    const size = screen.getByRole("spinbutton", { name: "Font size" });
    const textNodeContaining = (value: string) => {
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        if (node.data.includes(value)) return node;
      }
      throw new Error(`Missing text node containing ${value}`);
    };
    const selectSubstring = (value: string) => {
      const node = textNodeContaining(value);
      const start = node.data.indexOf(value);
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + value.length);
      selection.removeAllRanges();
      selection.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    };
    const changeSize = (value: string) => {
      size.focus();
      expect(size).toHaveFocus();
      fireEvent.change(size, { target: { value } });
      expect(size).toHaveFocus();
      fireEvent.blur(size);
    };

    selectSubstring("Beta");
    size.focus();
    expect(size).toHaveFocus();
    fireEvent.change(size, { target: { value: "12" } });
    expect(size).toHaveFocus();
    await waitFor(() => expect(textNodeContaining("Beta").parentElement?.closest<HTMLElement>('[style*="font-size"]')?.style.fontSize).toBe("12px"));
    fireEvent.keyDown(size, { key: "Enter" });
    await waitFor(() => expect(textNodeContaining("Beta").parentElement?.closest<HTMLElement>('[style*="font-size"]')?.style.fontSize).toBe("12px"));
    expect([...editor.querySelectorAll("li")].map((item) => item.textContent)).toEqual(["Alpha Beta Gamma", "Following point"]);

    const wholeLine = document.createRange();
    wholeLine.selectNodeContents(editor.querySelector("li")!);
    selection.removeAllRanges();
    selection.addRange(wholeLine);
    document.dispatchEvent(new Event("selectionchange"));
    changeSize("20");
    await waitFor(() => expect(textNodeContaining("Beta").parentElement?.closest<HTMLElement>('[style*="font-size"]')?.style.fontSize).toBe("20px"));
    expect(textNodeContaining("Alpha").parentElement?.closest<HTMLElement>('[style*="font-size"]')?.style.fontSize).toBe("20px");
    expect(textNodeContaining("Gamma").parentElement?.closest<HTMLElement>('[style*="font-size"]')?.style.fontSize).toBe("20px");
    expect(textNodeContaining("Following").parentElement?.closest<HTMLElement>('[style*="font-size"]')).toBeNull();

    selectSubstring("Beta");
    // Replacing equivalent authored DOM simulates Safari detaching a saved
    // Range during a controlled contenteditable publication.
    editor.innerHTML = editor.innerHTML;
    changeSize("28");
    await waitFor(() => expect(textNodeContaining("Beta").parentElement?.closest<HTMLElement>('[style*="font-size"]')?.style.fontSize).toBe("28px"));
    expect(textNodeContaining("Alpha").parentElement?.closest<HTMLElement>('[style*="font-size"]')?.style.fontSize).toBe("20px");
    expect(editor.closest<HTMLElement>(".note-block")?.style.fontSize).not.toBe("28px");
    expect([...editor.querySelectorAll("li")].map((item) => item.textContent)).toEqual(["Alpha Beta Gamma", "Following point"]);
    expect(editor.querySelectorAll("li:empty")).toHaveLength(0);
    expect(editor.textContent).toBe("Alpha Beta GammaFollowing point");
  });

  it("updates valid font-size edits immediately and clamps on Enter or blur", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(editor);
    const size = screen.getByRole("spinbutton", { name: "Font size" });
    const block = editor.closest<HTMLElement>(".note-block")!;

    fireEvent.focus(size);
    fireEvent.change(size, { target: { value: "" } });
    expect(size).toHaveValue(null);
    fireEvent.change(size, { target: { value: "32" } });
    expect(size).toHaveValue(32);
    await waitFor(() => expect(block.style.fontSize).toBe("32px"));
    fireEvent.blur(size);
    await waitFor(() => expect(block.style.fontSize).toBe("32px"));

    fireEvent.focus(size);
    fireEvent.change(size, { target: { value: "3" } });
    expect(block.style.fontSize).toBe("32px");
    fireEvent.keyDown(size, { key: "Enter" });
    await waitFor(() => expect(block.style.fontSize).toBe("8px"));
  });

  it("applies a whole-box size across mixed rich-text formatting", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(editor);
    editor.innerHTML = '<div><strong>Bold</strong> <span style="font-size: 12px; color: #123456">colored</span> <a href="#" style="font-size: 11px">linked</a></div>';
    fireEvent.input(editor);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    document.dispatchEvent(new Event("selectionchange"));

    const size = screen.getByRole("spinbutton", { name: "Font size" });
    fireEvent.focus(size);
    fireEvent.change(size, { target: { value: "31" } });
    fireEvent.blur(size);

    await waitFor(() => expect(editor.closest<HTMLElement>(".note-block")?.style.fontSize).toBe("31px"));
    expect(editor.querySelector("strong")).toHaveTextContent("Bold");
    expect(["#123456", "rgb(18, 52, 86)"]).toContain(editor.querySelector("span")?.style.color);
    expect(editor.querySelector("a")).toHaveTextContent("linked");
    expect(editor.innerHTML).not.toMatch(/font-size/i);
  });

  it("places list controls immediately before Highlight and applies both list formats without losing editor focus", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(editor);

    const commandStates = new Set<string>();
    const originalExecCommand = document.execCommand;
    const originalQueryCommandState = document.queryCommandState;
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: vi.fn((command: string) => {
        const listTag = command === "insertUnorderedList" ? "ul" : command === "insertOrderedList" ? "ol" : null;
        if (!listTag) return false;
        const source = editor.querySelector("div, li")!;
        const list = document.createElement(listTag);
        const item = document.createElement("li");
        item.innerHTML = source.innerHTML;
        list.appendChild(item);
        source.replaceWith(list);
        commandStates.add(command);
        const selection = window.getSelection()!;
        const range = document.createRange();
        range.selectNodeContents(item);
        selection.removeAllRanges();
        selection.addRange(range);
        return true;
      }),
    });
    Object.defineProperty(document, "queryCommandState", {
      configurable: true,
      value: vi.fn((command: string) => commandStates.has(command)),
    });

    try {
      const toolbar = screen.getByRole("region", { name: "Formatting toolbar" });
      const unordered = within(toolbar).getByRole("button", { name: "Bulleted list" });
      const ordered = within(toolbar).getByRole("button", { name: "Numbered list" });
      const highlight = within(toolbar).getByRole("button", { name: "Highlight" });
      expect(unordered.nextElementSibling).toBe(ordered);
      expect(ordered.nextElementSibling).toBe(highlight);
      expect(unordered).toHaveAttribute("title", "Toggle bulleted list");
      expect(ordered).toHaveAttribute("title", "Toggle numbered list");

      const paragraph = editor.querySelector("div")!.firstChild!;
      const range = document.createRange();
      range.selectNodeContents(paragraph);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));

      await user.click(unordered);
      await waitFor(() => expect(editor.querySelector("ul > li")).not.toBeNull());
      expect(editor).toHaveFocus();
      expect(unordered).toHaveAttribute("aria-pressed", "true");

      const orderedParagraph = editor.querySelector("li")!.firstChild!;
      const orderedRange = document.createRange();
      orderedRange.selectNodeContents(orderedParagraph);
      selection.removeAllRanges();
      selection.addRange(orderedRange);
      document.dispatchEvent(new Event("selectionchange"));

      await user.click(ordered);
      await waitFor(() => expect(editor.querySelector("ol > li")).not.toBeNull());
      expect(editor).toHaveFocus();
      expect(ordered).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: "Highlight" })).toBeInTheDocument();
    } finally {
      if (originalExecCommand) Object.defineProperty(document, "execCommand", { configurable: true, value: originalExecCommand });
      else delete (document as Partial<Document>).execCommand;
      if (originalQueryCommandState) Object.defineProperty(document, "queryCommandState", { configurable: true, value: originalQueryCommandState });
      else delete (document as Partial<Document>).queryCommandState;
    }
  });

  it("tracks every toggleable format and highlighted text from the caret", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await user.click(editor);

    const originalQueryCommandState = document.queryCommandState;
    Object.defineProperty(document, "queryCommandState", {
      configurable: true,
      value: vi.fn((command: string) => {
        const node = window.getSelection()?.anchorNode;
        const element = node instanceof HTMLElement ? node : node?.parentElement;
        if (!element) return false;
        const selector = command === "bold" ? "strong, b" : command === "italic" ? "em, i" : command === "underline" ? "u" : command === "insertUnorderedList" ? "ul" : command === "insertOrderedList" ? "ol" : "";
        return !!selector && !!element.closest(selector);
      }),
    });

    try {
      editor.innerHTML = '<div><strong>Bold</strong> plain <em>Italic</em> <u>Underlined</u> <span style="background-color: #fff0a8">Highlighted</span> <ul><li>Bulleted</li></ul> <ol><li>Numbered</li></ol></div>';
      const strongText = editor.querySelector("strong")!.firstChild!;
      placeCollapsedCaret(strongText, strongText.textContent!.length);
      const toolbar = screen.getByRole("region", { name: "Formatting toolbar" });
      const button = (name: string) => within(toolbar).getByRole("button", { name });

      await waitFor(() => {
        expect(button("Bold")).toHaveAttribute("aria-pressed", "true");
        expect(button("Italic")).toHaveAttribute("aria-pressed", "false");
        expect(button("Underline")).toHaveAttribute("aria-pressed", "false");
        expect(button("Bulleted list")).toHaveAttribute("aria-pressed", "false");
        expect(button("Numbered list")).toHaveAttribute("aria-pressed", "false");
      });
      expect(button("Bold")).not.toHaveClass("active");
      expect(button("Highlight")).toHaveAttribute("aria-pressed", "false");
      expect(document.querySelector(".color-control input")).not.toHaveAttribute("aria-pressed");

      const plainBlock = [...editor.querySelectorAll("div")].find((item) => item.textContent?.includes("plain"))!;
      const plainText = [...plainBlock.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.includes("plain"))!;
      placeCollapsedCaret(plainText, 1);
      await waitFor(() => {
        expect(button("Bold")).toHaveAttribute("aria-pressed", "false");
        expect(button("Italic")).toHaveAttribute("aria-pressed", "false");
        expect(button("Underline")).toHaveAttribute("aria-pressed", "false");
        expect(button("Bulleted list")).toHaveAttribute("aria-pressed", "false");
        expect(button("Numbered list")).toHaveAttribute("aria-pressed", "false");
        expect(button("Highlight")).toHaveAttribute("aria-pressed", "false");
      });

      const highlightedText = editor.querySelector<HTMLElement>('[style*="background-color"]')!.firstChild!;
      placeCollapsedCaret(highlightedText, 1);
      await waitFor(() => expect(button("Highlight")).toHaveAttribute("aria-pressed", "true"));

      const listText = editor.querySelector("ul li")!.firstChild!;
      placeCollapsedCaret(listText, 1);
      await waitFor(() => {
        expect(button("Bulleted list")).toHaveAttribute("aria-pressed", "true");
        expect(button("Numbered list")).toHaveAttribute("aria-pressed", "false");
      });

      const orderedText = editor.querySelector("ol li")!.firstChild!;
      placeCollapsedCaret(orderedText, 1);
      await waitFor(() => {
        expect(button("Bulleted list")).toHaveAttribute("aria-pressed", "false");
        expect(button("Numbered list")).toHaveAttribute("aria-pressed", "true");
      });
    } finally {
      if (originalQueryCommandState) Object.defineProperty(document, "queryCommandState", { configurable: true, value: originalQueryCommandState });
      else delete (document as Partial<Document>).queryCommandState;
    }
  });

  it("preserves a collapsed caret for prospective toggles, toggles off, and isolates formatting between editors", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const editors = screen.getAllByRole("textbox", { name: "body text block" });
    const firstEditor = editors[0];
    const secondEditor = editors[1];
    const originalExecCommand = document.execCommand;
    const originalQueryCommandState = document.queryCommandState;
    const commandStates = new WeakMap<HTMLElement, Set<string>>();
    const collapsedCommands: string[] = [];
    const stateFor = (editor: HTMLElement) => {
      const current = commandStates.get(editor);
      if (current) return current;
      const next = new Set<string>();
      commandStates.set(editor, next);
      return next;
    };
    Object.defineProperty(document, "queryCommandState", {
      configurable: true,
      value: vi.fn((command: string) => !!currentSelectionEditor() && stateFor(currentSelectionEditor()!).has(command)),
    });
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: vi.fn((command: string) => {
        const editor = currentSelectionEditor();
        const range = window.getSelection()?.rangeCount ? window.getSelection()!.getRangeAt(0) : null;
        if (!editor || !range) return false;
        if (range.collapsed) collapsedCommands.push(command);
        const states = stateFor(editor);
        if (command === "insertUnorderedList" || command === "insertOrderedList") {
          const other = command === "insertUnorderedList" ? "insertOrderedList" : "insertUnorderedList";
          if (states.has(command)) states.delete(command); else { states.add(command); states.delete(other); }
        } else if (states.has(command)) states.delete(command);
        else states.add(command);
        return true;
      }),
    });

    try {
      await user.click(firstEditor);
      const firstText = firstEditor.querySelector("div")!.firstChild!;
      placeCollapsedCaret(firstText, 2);
      const toolbar = screen.getByRole("region", { name: "Formatting toolbar" });
      const bold = within(toolbar).getByRole("button", { name: "Bold" });
      const italic = within(toolbar).getByRole("button", { name: "Italic" });
      const underline = within(toolbar).getByRole("button", { name: "Underline" });
      const unordered = within(toolbar).getByRole("button", { name: "Bulleted list" });
      const ordered = within(toolbar).getByRole("button", { name: "Numbered list" });
      const selectionBefore = window.getSelection()!.getRangeAt(0);
      const caretNodeBefore = selectionBefore.startContainer;
      const caretOffsetBefore = selectionBefore.startOffset;

      bold.focus();
      await user.keyboard("{Enter}");
      expect(firstEditor).toHaveFocus();
      expect(window.getSelection()!.getRangeAt(0).collapsed).toBe(true);
      expect(window.getSelection()!.getRangeAt(0).startContainer).toBe(caretNodeBefore);
      expect(window.getSelection()!.getRangeAt(0).startOffset).toBe(caretOffsetBefore);
      expect(bold).toHaveAttribute("aria-pressed", "true");
      expect(collapsedCommands).toContain("bold");

      await user.click(italic);
      expect(bold).toHaveAttribute("aria-pressed", "true");
      expect(italic).toHaveAttribute("aria-pressed", "true");
      await user.click(bold);
      expect(bold).toHaveAttribute("aria-pressed", "false");
      expect(italic).toHaveAttribute("aria-pressed", "true");
      await user.click(italic);
      expect(bold).toHaveAttribute("aria-pressed", "false");
      expect(italic).toHaveAttribute("aria-pressed", "false");
      await user.click(bold);

      await user.keyboard("formatted");
      expect(bold).toHaveAttribute("aria-pressed", "true");
      await user.click(bold);
      expect(bold).toHaveAttribute("aria-pressed", "false");
      await user.keyboard("plain");
      expect(bold).toHaveAttribute("aria-pressed", "false");

      await user.click(italic);
      expect(italic).toHaveAttribute("aria-pressed", "true");
      await user.click(italic);
      expect(italic).toHaveAttribute("aria-pressed", "false");
      await user.click(underline);
      expect(underline).toHaveAttribute("aria-pressed", "true");
      await user.click(underline);
      expect(underline).toHaveAttribute("aria-pressed", "false");
      await user.click(unordered);
      expect(unordered).toHaveAttribute("aria-pressed", "true");
      await user.click(unordered);
      expect(unordered).toHaveAttribute("aria-pressed", "false");
      await user.click(ordered);
      expect(ordered).toHaveAttribute("aria-pressed", "true");
      await user.click(ordered);
      expect(ordered).toHaveAttribute("aria-pressed", "false");

      await user.click(secondEditor);
      placeCollapsedCaret(secondEditor.querySelector("div")!.firstChild!, 1);
      await waitFor(() => {
        expect(secondEditor).toHaveFocus();
        expect(bold).toHaveAttribute("aria-pressed", "false");
        expect(italic).toHaveAttribute("aria-pressed", "false");
        expect(underline).toHaveAttribute("aria-pressed", "false");
        expect(unordered).toHaveAttribute("aria-pressed", "false");
        expect(ordered).toHaveAttribute("aria-pressed", "false");
      });
      expect(commandStates.get(secondEditor)).toEqual(new Set());
    } finally {
      if (originalExecCommand) Object.defineProperty(document, "execCommand", { configurable: true, value: originalExecCommand });
      else delete (document as Partial<Document>).execCommand;
      if (originalQueryCommandState) Object.defineProperty(document, "queryCommandState", { configurable: true, value: originalQueryCommandState });
      else delete (document as Partial<Document>).queryCommandState;
    }
  });

  it("coalesces repeated rich-text typing into one app-level Undo step", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    const originalText = editor.textContent;
    await user.click(editor);
    await user.keyboard("{Meta>}a{/Meta}first");
    await user.keyboard(" second");
    expect(editor).toHaveTextContent("first second");

    await user.keyboard("{Meta>}z{/Meta}");
    await waitFor(() => expect(editor).toHaveTextContent(originalText ?? ""));
    expect(editor).toHaveFocus();
    expect(screen.getByRole("button", { name: "Redo" })).toBeEnabled();
  });

  it("copies a notebook page's text-box layout while clearing non-title text", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const before = screen.getAllByTestId(/^filmstrip-page-/).length;
    await user.click(screen.getByRole("button", { name: "Duplicate Working premise" }));
    await waitFor(() => expect(screen.getAllByTestId(/^filmstrip-page-/)).toHaveLength(before + 1));
    expect(screen.getByRole("textbox", { name: "title text block" })).toHaveTextContent("A system for connected thought");
    screen.getAllByRole("textbox", { name: /^(body|callout) text block$/ }).forEach((editor) => expect(editor).toHaveTextContent(""));
    const pageLabels = screen.getAllByTestId(/^filmstrip-page-/).map((button) => button.getAttribute("aria-label"));
    expect(pageLabels).toEqual(["Open Working premise", "Open Page 2", "Open Interaction model", "Open Open questions"]);
  });

  it("keeps quick delete toggled on for mass object deletion", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const deleteButton = screen.getByRole("button", { name: "Quick delete objects" });
    expect(deleteButton).toHaveAttribute("aria-pressed", "false");
    await user.click(deleteButton);
    expect(deleteButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Quick delete on · click an object · Esc to stop")).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByTestId("object-block-2"));
    await waitFor(() => expect(screen.queryByTestId("object-block-2")).not.toBeInTheDocument());
    fireEvent.pointerDown(screen.getByTestId("object-block-3"));
    await waitFor(() => expect(screen.queryByTestId("object-block-3")).not.toBeInTheDocument());
    expect(deleteButton).toHaveAttribute("aria-pressed", "true");
    await user.click(deleteButton);
    expect(deleteButton).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("button", { name: "Move object to Trash" })).not.toBeInTheDocument();
  });

  it("keeps the notebook filmstrip position synchronized with page navigation", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 1 of 3");
    expect(screen.getByTestId("filmstrip-page-systems-1")).toHaveAttribute("aria-current", "page");
    await user.click(screen.getByRole("button", { name: "Next notebook page" }));
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 2 of 3");
    expect(screen.getByTestId("filmstrip-page-systems-2")).toHaveAttribute("aria-current", "page");
    await user.click(screen.getByRole("button", { name: "Next notebook page" }));
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 3 of 3");
    expect(screen.getByTestId("filmstrip-page-systems-3")).toHaveAttribute("aria-current", "page");
    await user.click(screen.getByRole("button", { name: "Previous notebook page" }));
    expect(screen.getByLabelText("Notebook page position")).toHaveTextContent("Page 2 of 3");
    expect(screen.getByTestId("filmstrip-page-systems-2")).toHaveAttribute("aria-current", "page");
  });

  it("creates a new text box on top of a larger existing text box", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 820, bottom: 1060, width: 820, height: 1060, toJSON: () => ({}) });
    const before = document.querySelectorAll('[data-testid^="object-"]').length;
    await user.click(screen.getByRole("button", { name: "Text" }));
    const target = screen.getAllByRole("textbox", { name: "body text block" })[0];
    fireEvent.pointerDown(target, { clientX: 220, clientY: 240, pointerId: 1 });
    fireEvent.pointerUp(stage, { clientX: 220, clientY: 240, pointerId: 1 });
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="object-"]').length).toBe(before + 1));
    expect(screen.getAllByRole("textbox", { name: "body text block" }).at(-1)).toHaveTextContent("Type here…");
  });

  it("names a link-created notebook from the selected source block", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    fireEvent.focus(editor);
    fireEvent.keyDown(editor, { key: "k", metaKey: true });
    expect(await screen.findByRole("dialog", { name: "Choose a destination" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create and link a notebook note" }));
    const linkedTitle = "The useful unit is not the file—it is the idea. A paragraph,…";
    const linkedObject = screen.getByRole("button", { name: /Open linked object:/ });
    expect(linkedObject).toHaveAccessibleName(`Open linked object: ${linkedTitle}`);
    await user.click(linkedObject);
    expect(await screen.findByRole("button", { name: `Open ${linkedTitle}` })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("textbox", { name: "title text block" })).toHaveTextContent(linkedTitle);
    await user.click(screen.getByRole("tab", { name: "Properties" }));
    expect(screen.getByRole("textbox", { name: "Note name" })).toHaveValue(linkedTitle);
    expect(screen.getByRole("textbox", { name: "Page name" })).toHaveValue(linkedTitle);
    await openSidebar(user);
    await waitFor(() => expect(screen.getByRole("treeitem", { name: /New Notes 2 items/ })).toHaveTextContent("The useful unit is not the file—it is the idea. A paragraph,…"));
    expect(screen.queryByRole("treeitem", { name: /Untitled note/ })).not.toBeInTheDocument();
  });

  it("turns one selected character into a link without linking the surrounding text", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const editor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    fireEvent.focus(editor);
    const originalText = editor.textContent;
    const textNode = editor.querySelector("div")?.firstChild;
    expect(textNode?.nodeType).toBe(Node.TEXT_NODE);

    const range = document.createRange();
    range.setStart(textNode!, 0);
    range.setEnd(textNode!, 1);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));

    // Moving focus to the toolbar must not discard the exact saved text range.
    selection.removeAllRanges();
    document.dispatchEvent(new Event("selectionchange"));
    const linkButton = screen.getByRole("button", { name: "Create deep link" });
    linkButton.focus();
    await user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "Choose a destination" });
    await user.click(within(dialog).getAllByRole("button", { name: /Source material & excerpts/ })[0]);

    const currentEditor = screen.getAllByRole("textbox", { name: "body text block" })[0];
    await waitFor(() => expect(currentEditor.innerHTML).toContain("inline-deep-link"));
    const linkedCharacter = currentEditor.querySelector<HTMLAnchorElement>("a.inline-deep-link")!;
    expect(linkedCharacter).toHaveTextContent("T");
    expect(linkedCharacter.textContent).toHaveLength(1);
    expect(currentEditor.textContent).toBe(originalText);
    expect(linkedCharacter.nextSibling?.textContent).toMatch(/^he useful unit/);
  });

  it("keeps typed rich text in normal left-to-right order", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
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
    await openSystemNote(user);
    const link = await screen.findByRole("link", { name: "References preserve the surrounding network." });
    await user.click(link);
    const location = screen.getByRole("navigation", { name: "Current location" });
    await waitFor(() => expect(location).toHaveTextContent("Source material & excerpts"));
    expect(screen.getByTestId("immediate-trail-predecessor")).toHaveTextContent("A system for connected thought");
    await user.click(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(location).toHaveTextContent("A system for connected thought"));
    expect(screen.getByTestId("immediate-trail-predecessor")).toHaveTextContent("Quick capture");
    await user.click(screen.getByRole("button", { name: "Forward" }));
    await waitFor(() => expect(screen.getByTestId("immediate-trail-predecessor")).toHaveTextContent("A system for connected thought"));
    expect(location).toHaveTextContent("Source material & excerpts");
  });

  it("records an authored owned-folder link through the real activation handler", async () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.links.push({ id: "authored-owned-folder", source: { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" }, target: { kind: "folder", id: "folder-sources" }, label: "Research source", context: "Owned source folder", createdAt: "2026-07-16T00:00:00.000Z" });
    await workspaceStorage.saveWorkspace(workspace);
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    await user.click(screen.getByRole("button", { name: /Research sourceOwned source folder/ }));
    await user.click(within(screen.getByRole("complementary", { name: "File locations" })).getByRole("button", { name: "All notes & canvases" }));
    await user.dblClick(await screen.findByRole("gridcell", { name: "Source material & excerpts" }));
    await waitFor(() => expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("Source material & excerpts"));
    const trigger = await screen.findByRole("button", { name: /Open current path/ });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: /Journey to Source material/ });
    expect(within(dialog).getByRole("list", { name: "Current origin or contextual trail" })).toHaveTextContent("Source material & excerpts");
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("uses the compact Path Traces shell for a one-station journey", async () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.notes.find((note) => note.id === "systems-note")!.originLinkId = undefined;
    await workspaceStorage.saveWorkspace(workspace);
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    await user.click(await screen.findByRole("button", { name: "Open current path" }));

    const dialog = await screen.findByRole("dialog", { name: /Journey to A system for connected thought/ });
    expect(dialog).toHaveClass("is-compact-trail");
    expect(within(dialog).getAllByRole("listitem").filter((row) => row.hasAttribute("data-station-id"))).toHaveLength(1);
  });

  it("shows the source page ordinal on an earlier durable-origin station and the open ordinal on the current station", async () => {
    const workspace = structuredClone(starterWorkspace);
    const systems = workspace.notes.find((note) => note.id === "systems-note")!;
    const source = workspace.notes.find((note) => note.id === "source-note")!;
    systems.title = "A deliberately long connected-thought system title that wraps without colliding with its path metadata";
    workspace.links[0].source = { kind: "page", id: systems.pages[1].id, noteId: systems.id, pageId: systems.pages[1].id };
    await workspaceStorage.saveWorkspace(workspace);

    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await user.dblClick(screen.getByTestId("note-source-note"));
    await user.click(screen.getByRole("button", { name: "Next notebook page" }));
    await user.click(await screen.findByRole("button", { name: "Open current path" }));

    const dialog = await screen.findByRole("dialog", { name: /Journey to Source material/ });
    const stationRows = within(dialog).getAllByRole("listitem").filter((row) => row.hasAttribute("data-station-id"));
    const sourceRow = stationRows.find((row) => row.textContent?.includes(source.title));
    const systemsRow = stationRows.find((row) => row.textContent?.includes(systems.title));
    expect(systemsRow).toHaveTextContent("Page 2");
    expect(sourceRow).toHaveTextContent("Page 2");
    expect(sourceRow).toHaveTextContent("Current");
    stationRows.forEach((row) => expect(row.querySelectorAll(".station-page-number")).toHaveLength(1));
  });

  it("keeps the filesystem rail continuous while showing a folder-opened final note on the saved rail", async () => {
    const workspace = structuredClone(starterWorkspace);
    const folder = workspace.folders.find((item) => item.id === "folder-sources")!;
    folder.name = "DnD";
    const finalNote = workspace.notes.find((note) => note.id === "source-note")!;
    finalNote.title = "Cragmaw tribe";
    finalNote.pages[0].title = "Page 1";
    workspace.links.push({ id: "authored-days-folder", source: { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" }, target: { kind: "folder", id: folder.id }, label: "days", context: "Continue to DnD", createdAt: "2026-07-18T00:00:00.000Z" });
    await workspaceStorage.saveWorkspace(workspace);
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    await user.click(screen.getByRole("button", { name: /daysContinue to DnD/ }));
    await user.click(within(screen.getByRole("complementary", { name: "File locations" })).getByRole("button", { name: "All notes & canvases" }));
    await user.dblClick(await screen.findByRole("gridcell", { name: "Cragmaw tribe" }));
    await waitFor(() => expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("Cragmaw tribe"));
    await user.click(await screen.findByRole("button", { name: /Open current path/ }));
    const dialog = await screen.findByRole("dialog", { name: /Journey to Cragmaw tribe/ });
    const rows = within(dialog).getAllByRole("listitem");
    const stationRows = rows.filter((row) => row.hasAttribute("data-station-id"));
    expect(stationRows).toHaveLength(3);
    const finalRow = stationRows.at(-1);
    expect(finalRow).not.toBeUndefined();
    expect(finalRow!).toHaveAttribute("data-lane", "saved");
    expect(finalRow!).toHaveTextContent("Cragmaw tribe");
    expect(finalRow!).toHaveTextContent("Page 1");
    stationRows.forEach((row) => expect(row.querySelectorAll(".station-page-number")).toHaveLength(1));
    expect(finalRow!).toHaveTextContent("Current");
    expect(finalRow!.querySelectorAll(".route-station")).toHaveLength(1);
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("suspends the project trace across Dashboard and starts a fresh file-system entry", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    await openSidebar(user);
    await user.click(within(screen.getByRole("tree", { name: "Files and folders" })).getByRole("button", { name: "Open Research folder" }));
    await user.click(within(screen.getByRole("complementary", { name: "File locations" })).getByRole("button", { name: "Dashboard" }));
    await user.click(screen.getByRole("button", { name: "Open files" }));
    await user.click(within(screen.getByRole("complementary", { name: "File locations" })).getByRole("button", { name: "All notes & canvases" }));
    await user.dblClick(await screen.findByRole("gridcell", { name: "Source material & excerpts" }));
    await waitFor(() => expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("Source material & excerpts"));
    const trigger = await screen.findByRole("button", { name: "Open current path" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: /Journey to Source material/ });
    const freshStations = within(dialog).getByRole("list", { name: "Current origin or contextual trail" }).querySelectorAll(".weave-station");
    expect([...freshStations].some((station) => station.textContent?.includes("Research"))).toBe(false);
    await user.keyboard("{Escape}");
    for (let step = 0; step < 5 && !screen.queryByRole("heading", { name: "Research" }); step += 1) {
      const backFromFileSystem = screen.queryByRole("button", { name: "Back from file system" });
      const back = screen.queryByRole("button", { name: "Back" });
      if (backFromFileSystem && !backFromFileSystem.hasAttribute("disabled")) await user.click(backFromFileSystem);
      else if (back && !back.hasAttribute("disabled")) await user.click(back);
      else break;
    }
    await waitFor(() => expect(screen.getByRole("heading", { name: "Research" })).toBeInTheDocument());
    await user.dblClick(await screen.findByRole("gridcell", { name: "Sources" }));
    await user.dblClick(await screen.findByRole("gridcell", { name: "Source material & excerpts" }));
    await waitFor(() => expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("Source material & excerpts"));
    const restoredTrigger = await screen.findByRole("button", { name: /Open current path|Open link path/ });
    expect(restoredTrigger).toHaveAttribute("aria-expanded", "false");
    await user.click(restoredTrigger);
    const restoredDialog = screen.getByRole("dialog", { name: /Journey to Source material/ });
    expect(within(restoredDialog).getByRole("list", { name: "Current origin or contextual trail" })).toHaveTextContent("Research");
  });

  it("opens a direct explorer file as the selected file-system entry by click and Enter", async () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.files.push({ id: "direct-file", folderId: "folder-sources", assetId: "asset-direct-file", name: "direct-source.txt", mime: "text/plain", size: 128, updatedAt: "2026-07-17T00:00:00.000Z" });
    await workspaceStorage.saveWorkspace(workspace);
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);

    const tree = screen.getByRole("tree", { name: "Files and folders" });
    const fileRow = within(tree).getByText("direct-source.txt").closest<HTMLElement>("[role=treeitem]");
    expect(fileRow).not.toBeNull();
    await user.click(fileRow!);
    const explorer = await screen.findByRole("region", { name: "File system" });
    expect(within(explorer).getByRole("gridcell", { name: "direct-source.txt" })).toHaveClass("selected");

    await user.click(within(explorer).getByRole("button", { name: "Back from file system" }));
    await waitFor(() => expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("A system for connected thought"));
    const restoredRow = within(screen.getByRole("tree", { name: "Files and folders" })).getByText("direct-source.txt").closest<HTMLElement>("[role=treeitem]");
    expect(restoredRow).not.toBeNull();
    restoredRow!.focus();
    await user.keyboard("{Enter}");
    const keyboardExplorer = await screen.findByRole("region", { name: "File system" });
    expect(within(keyboardExplorer).getByRole("gridcell", { name: "direct-source.txt" })).toHaveClass("selected");
  });

  it("moves the full selected file set to Trash when Delete is pressed on one file", async () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.files.push(
      { id: "selected-file-a", folderId: "folder-sources", assetId: "asset-selected-a", name: "selected-a.txt", mime: "text/plain", size: 128, updatedAt: "2026-07-17T00:00:00.000Z" },
      { id: "selected-file-b", folderId: "folder-sources", assetId: "asset-selected-b", name: "selected-b.txt", mime: "text/plain", size: 256, updatedAt: "2026-07-17T00:00:00.000Z" },
    );
    await workspaceStorage.saveWorkspace(workspace);
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    await user.click(within(screen.getByRole("region", { name: "Locations" })).getByRole("button", { name: "All Files" }));

    const explorer = await screen.findByRole("region", { name: "File system" });
    const first = within(explorer).getByRole("gridcell", { name: "selected-a.txt" });
    const second = within(explorer).getByRole("gridcell", { name: "selected-b.txt" });
    fireEvent.click(first, { ctrlKey: true });
    fireEvent.click(second, { ctrlKey: true });
    expect(within(explorer).getByRole("gridcell", { name: "selected-a.txt" })).toHaveClass("selected");
    expect(within(explorer).getByRole("gridcell", { name: "selected-b.txt" })).toHaveClass("selected");

    within(explorer).getByRole("gridcell", { name: "selected-b.txt" }).focus();
    await user.keyboard("{Delete}");
    await waitFor(() => expect(within(explorer).queryByRole("gridcell", { name: "selected-a.txt" })).not.toBeInTheDocument());
    expect(within(explorer).queryByRole("gridcell", { name: "selected-b.txt" })).not.toBeInTheDocument();
  });


  it("keeps page links visible while objects are selected and unlinks without deleting embedded text", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const linksSection = screen.getByText("Links on this page").closest("section")!;
    expect(within(linksSection).getByRole("button", { name: /^Source materialLinked text on Working premise$/ })).toBeInTheDocument();

    await user.click(screen.getAllByRole("textbox", { name: "body text block" })[0]);
    expect(within(linksSection).getByRole("button", { name: /^Source materialLinked text on Working premise$/ })).toBeInTheDocument();

    await user.click(within(linksSection).getByRole("button", { name: "Remove link to Source material" }));
    expect(document.querySelector("#editor-block-4")).toHaveTextContent("References preserve the surrounding network.");
    expect(screen.queryByRole("link", { name: "References preserve the surrounding network." })).not.toBeInTheDocument();
    expect(within(linksSection).queryByRole("button", { name: /^Source materialLinked text on Working premise$/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByRole("link", { name: "References preserve the surrounding network." })).toBeInTheDocument();
  });

  it("shows the complete saved link chain without repeating the click journey", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("heading", { name: "Welcome back.", level: 1 });
    await user.click(screen.getByRole("button", { name: /Quick captureNew Notes/ }));
    await user.click(screen.getByRole("button", { name: "Page settings" }));
    await user.click(await screen.findByRole("button", { name: /Connected thoughtLinked from Quick capture/ }));

    const followSystemLink = async () => {
      await user.click(await screen.findByRole("link", { name: "References preserve the surrounding network." }));
    };
    const followSourceBacklink = async () => {
      const linkedFrom = screen.getByText("Linked from").closest("section");
      expect(linkedFrom).not.toBeNull();
      await user.click(linkedFrom!.querySelector<HTMLButtonElement>(".reference-card")!);
    };

    await followSystemLink();
    for (let index = 0; index < 3; index += 1) {
      await followSourceBacklink();
      await followSystemLink();
    }

    const trigger = screen.getByRole("button", { name: "Open current path" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    const scrollHeight = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(900);
    await user.click(trigger);
    const trace = screen.getByRole("dialog", { name: /Journey to Source material/ });
    const list = within(trace).getByRole("list", { name: "Current origin or contextual trail" });
    expect(trace).not.toHaveClass("is-compact-trail");
    expect(trace.style.getPropertyValue("--production-filesystem-x")).toBe("85px");
    expect(trace.style.getPropertyValue("--production-saved-x")).toBe("296px");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(within(list).getAllByRole("listitem").length).toBeGreaterThanOrEqual(1);
    expect(within(list).getAllByRole("listitem").at(-1)).toHaveTextContent("Source material & excerpts");
    expect(within(list).getAllByRole("listitem").at(-1)?.querySelector("[aria-current=location]")).not.toBeNull();
    expect(within(list).getAllByRole("listitem")[0]).toHaveClass("link-path-step");
    expect(within(trace).queryByRole("combobox")).not.toBeInTheDocument();
    await waitFor(() => expect(list.scrollTop).toBe(900));
    expect(list).toHaveClass("navigation-trace-list");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /Journey to Source material/ })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    scrollHeight.mockRestore();
  });

  it("shows an explicit unlinked current-path state and restores keyboard focus", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await user.dblClick(screen.getByTestId("note-capture-note"));
    const trigger = await screen.findByRole("button", { name: "Open current path" });
    trigger.focus();
    await user.keyboard("{Enter}");

    const dialog = await screen.findByRole("dialog", { name: /Journey to Quick capture/ });
    expect(within(dialog).getByRole("list", { name: "Current origin or contextual trail" })).toHaveTextContent("Quick capture");
    const close = within(dialog).getByRole("button", { name: "Close current path" });
    await waitFor(() => expect(close).toBeInTheDocument());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("dismisses the current-path panel on an outside pointer", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSystemNote(user);
    const trigger = await screen.findByRole("button", { name: "Open current path" });
    await user.click(trigger);
    expect(screen.getByRole("dialog", { name: /Journey to / })).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Journey to / })).not.toBeInTheDocument());
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps a single origin trail when parallel connections exist", async () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.links.push(
      {
        id: "capture-to-source-direct-a",
        source: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" },
        target: { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" },
        label: "Source",
        context: "Direct route A",
        createdAt: "2026-07-11T00:00:00.000Z",
      },
      {
        id: "capture-to-source-direct-b",
        source: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" },
        target: { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" },
        label: "Source again",
        context: "Direct route B",
        createdAt: "2026-07-12T00:00:00.000Z",
      },
    );
    await workspaceStorage.saveWorkspace(workspace);

    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await user.dblClick(await screen.findByTestId("note-source-note"));
    const location = await screen.findByRole("navigation", { name: "Current location" });
    await waitFor(() => expect(location).toHaveTextContent("Source material & excerpts"));
    expect(location).toHaveTextContent("Source material & excerpts");

    const trigger = await screen.findByRole("button", { name: "Open current path" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: /Journey to Source material/ });
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(dialog).getByRole("list", { name: "Current origin or contextual trail" })).toHaveTextContent("A system for connected thought");
  });

  it("does not surface cycle alternatives", async () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.links.push({
      id: "source-back-to-capture",
      source: { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" },
      target: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" },
      label: "Quick capture",
      context: "Cycle route",
      createdAt: "2026-07-12T00:00:00.000Z",
    });
    await workspaceStorage.saveWorkspace(workspace);

    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
    await user.dblClick(await screen.findByTestId("note-capture-note"));
    const trigger = await screen.findByRole("button", { name: "Open current path" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: /Journey to Quick capture/ });
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
    expect(dialog).not.toHaveTextContent("Cycle revisit");
  });

  it("keeps a held inline-link preview open and preserves it when pinned across navigation", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const link = await screen.findByRole("link", { name: "References preserve the surrounding network." });

    vi.useFakeTimers();
    fireEvent.pointerDown(link, { clientX: 320, clientY: 220 });
    act(() => vi.advanceTimersByTime(421));
    expect(screen.getByRole("status", { name: /Link preview/ })).toBeInTheDocument();
    expect(screen.getByText("Focus preview")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Preview of/ })).toBeInTheDocument();
    expect(document.querySelector(".link-peek-copy p")).not.toBeInTheDocument();
    const previewTransform = (document.querySelector<HTMLElement>(".focus-preview-page")?.style.transform.match(/scale\(([^)]+)\)/)?.[1]);
    expect(Number(previewTransform)).toBeGreaterThan(.3);
    expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("A system for connected thought");
    fireEvent.pointerUp(link);
    expect(screen.getByRole("status", { name: /Link preview/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pin link preview" }));
    expect(screen.getByRole("dialog", { name: /Link preview/ })).toBeInTheDocument();
    vi.useRealTimers();

    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("Source material & excerpts"));
    expect(screen.getByRole("dialog", { name: /Link preview/ })).toBeInTheDocument();
  });

  it("expands, zooms, scrolls, resets, and resizes the Focus Preview", async () => {
    window.localStorage.setItem(COLOR_THEME_STORAGE_KEY, "dark");
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await waitFor(() => expect(screen.getByRole("main")).toHaveAttribute("data-theme", "dark"));
    await openSystemNote(user);
    const link = await screen.findByRole("link", { name: "References preserve the surrounding network." });

    fireEvent.keyDown(link, { key: "Enter", shiftKey: true });
    const preview = screen.getByRole("dialog", { name: /Link preview/ });
    expect(preview.querySelector(".focus-preview-page")).toHaveClass("dark-page");
    expect(within(preview).getByRole("button", { name: "Resize link preview" }).querySelector("svg")).not.toBeNull();
    const media = preview.querySelector<HTMLElement>(".link-peek-media")!;
    const viewport = preview.querySelector<HTMLElement>(".link-peek-viewport")!;
    const scrollExtent = preview.querySelector<HTMLElement>(".focus-preview-scroll-extent")!;
    expect(Number.parseFloat(scrollExtent.style.height)).toBeGreaterThan(210);
    vi.spyOn(media, "getBoundingClientRect").mockReturnValue({
      x: 100, y: 50, left: 100, top: 50, right: 700, bottom: 450,
      width: 600, height: 400, toJSON: () => ({}),
    });

    await user.click(within(preview).getByRole("button", { name: "Expand link preview" }));
    expect(preview).toHaveClass("is-expanded");
    expect(within(preview).getByRole("button", { name: "Restore link preview size" })).toBeInTheDocument();

    const pinch = new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -20, clientX: 400, clientY: 250 });
    media.dispatchEvent(pinch);
    await waitFor(() => expect(Number.parseFloat(viewport.style.width)).toBeGreaterThan(120));
    expect(within(preview).getByRole("button", { name: "Reset focus preview view" })).toHaveTextContent("122%");

    const nativeScroll = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaX: 24, deltaY: 18, clientX: 400, clientY: 250 });
    expect(media.dispatchEvent(nativeScroll)).toBe(true);
    expect(nativeScroll.defaultPrevented).toBe(false);

    media.scrollTop = 160;
    media.scrollLeft = 40;
    await user.click(within(preview).getByRole("button", { name: "Reset focus preview view" }));
    expect(viewport).toHaveStyle({ width: "100%", height: "100%" });
    expect(media.scrollTop).toBe(0);
    expect(media.scrollLeft).toBe(0);

    vi.spyOn(preview, "getBoundingClientRect").mockReturnValue({
      x: 500, y: 80, left: 500, top: 80, right: 860, bottom: 400,
      width: 360, height: 320, toJSON: () => ({}),
    });
    const resizeHandle = within(preview).getByRole("button", { name: "Resize link preview" });
    Object.defineProperties(resizeHandle, {
      setPointerCapture: { configurable: true, value: vi.fn() },
      hasPointerCapture: { configurable: true, value: vi.fn(() => true) },
      releasePointerCapture: { configurable: true, value: vi.fn() },
    });
    fireEvent.pointerDown(resizeHandle, { pointerId: 1, clientX: 500, clientY: 80 });
    fireEvent.pointerMove(resizeHandle, { pointerId: 1, clientX: 300, clientY: 20 });
    expect(preview).toHaveClass("is-custom-sized");
    expect(preview).toHaveStyle({ width: "560px", height: "380px", right: "164px", bottom: "368px" });
    fireEvent.pointerUp(resizeHandle, { pointerId: 1, clientX: 300, clientY: 20 });
    expect(resizeHandle.releasePointerCapture).toHaveBeenCalled();
  });

  it("pinch-zooms an open notebook around the trackpad pointer", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);

    const scroll = document.querySelector<HTMLElement>(".notebook-scroll")!;
    const wrap = scroll.querySelector<HTMLElement>(".canvas-wrap")!;
    const scrollBy = vi.fn();
    Object.defineProperty(scroll, "scrollBy", { configurable: true, value: scrollBy });
    vi.spyOn(wrap, "getBoundingClientRect").mockReturnValue({
      x: 120, y: 80, left: 120, top: 80, right: 920, bottom: 1080,
      width: 800, height: 1000, toJSON: () => ({}),
    });
    const animationFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 1;
    });

    const zoomValue = screen.getByRole("spinbutton", { name: "Notebook zoom percentage" }) as HTMLInputElement;
    expect(zoomValue).toHaveValue(78);
    fireEvent.wheel(scroll, { ctrlKey: true, deltaY: -10, clientX: 520, clientY: 380 });

    await waitFor(() => expect(zoomValue).not.toHaveValue(78));
    expect(Number(zoomValue.value)).toBeGreaterThan(78);
    expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: expect.any(Number), top: expect.any(Number) }));
    animationFrame.mockRestore();
  });

  it("keeps navigation grouped and lets the formatting toolbar collapse and move", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);

    const cluster = document.querySelector(".navigation-cluster");
    expect(cluster).toContainElement(screen.getByTestId("back-button"));
    expect(cluster).toContainElement(screen.getByTestId("forward-button"));
    const directory = screen.getByRole("navigation", { name: "Current location" });
    const traceButton = directory.querySelector<HTMLButtonElement>(".navigation-trace-trigger");
    expect(cluster).toContainElement(directory);
    expect(directory.lastElementChild).toBe(traceButton);
    await user.click(screen.getByRole("button", { name: "Workspace menu" }));
    expect(document.querySelector(".bottom-navigation")).toHaveClass("menu-open");
    expect(directory).toContainElement(traceButton);
    fireEvent.mouseLeave(screen.getByRole("button", { name: "Workspace menu" }).closest(".topbar")!);
    await waitFor(() => expect(document.querySelector(".surface-actions")).not.toBeInTheDocument());

    const toolbar = screen.getByRole("region", { name: "Formatting toolbar" });
    await user.click(screen.getByRole("button", { name: "Collapse formatting toolbar" }));
    expect(toolbar).toHaveClass("is-collapsed");
    expect(within(toolbar).queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Expand formatting toolbar" }));
    expect(toolbar).not.toHaveClass("is-collapsed");
    expect(within(toolbar).getByRole("button", { name: "Undo" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Collapse formatting toolbar" }));
    expect(toolbar).toHaveClass("is-collapsed");

    const handle = screen.getByRole("button", { name: "Move formatting toolbar" });
    fireEvent.pointerDown(handle, { clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { clientX: 180, clientY: 160 });
    fireEvent.pointerUp(window);
    expect(toolbar).toHaveStyle({ left: "170px", top: "150px", transform: "none" });
  });

  it("keeps the note navigation visible without a separate focus-mode feature", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    expect(screen.queryByRole("button", { name: "Enter focus mode" })).not.toBeInTheDocument();
    expect(document.querySelector(".surface-heading")).not.toBeInTheDocument();
    expect(screen.getByTestId("back-button")).toBeInTheDocument();
    expect(screen.getByTestId("forward-button")).toBeInTheDocument();
    expect(screen.getByLabelText("Notebook pages")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open zoom controls" }));
    expect(screen.getByRole("slider", { name: "Notebook zoom controls slider" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actual size" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fit page" })).toBeInTheDocument();
    const results = await axe.run(document.body, { resultTypes: ["violations"] });
    expect(results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical")).toEqual([]);
  });

  it("keeps the note stage mounted while detached sheets open and close", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await screen.findByRole("navigation", { name: "Current location" });
    await openSystemNote(user);
    const stage = screen.getByTestId("note-stage");

    expect(screen.getByRole("region", { name: "Locations" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lasso link" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import PDF or image" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close workspace" }));
    await user.click(screen.getByRole("button", { name: "Close inspector" }));

    expect(screen.getByTestId("note-stage")).toBe(stage);
    expect(screen.queryByRole("complementary", { name: "Workspace" })).not.toBeInTheDocument();
    expect(screen.getByTestId("back-button")).toBeInTheDocument();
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
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.click(screen.getByRole("button", { name: "Collapse Ideas" }));
    expect(screen.queryByTestId("note-systems-note")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Expand Ideas" }));
    await user.click(screen.getByRole("button", { name: "Actions for Ideas" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename Ideas" }));
    expect(screen.queryByRole("menu", { name: "Ideas actions" })).not.toBeInTheDocument();
    const input = screen.getByRole("textbox", { name: "Rename Ideas" });
    await user.clear(input);
    await user.type(input, "Projects{Enter}");
    expect(screen.getByRole("button", { name: "Collapse Projects" })).toBeInTheDocument();
  });

  it("moves explorer items by drag and drop", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await openSidebar(user);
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
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.upload(screen.getByLabelText("Explorer file input"), new File(["hello"], "research.txt", { type: "text/plain" }));
    expect((await screen.findAllByText("research.txt")).length).toBeGreaterThan(0);
    await openSystemNote(user);
    await user.click(screen.getAllByRole("button", { name: "Create deep link" })[0]);
    expect(await screen.findByRole("button", { name: /research.txtFile · Imported Material/ })).toBeInTheDocument();
  });
});
