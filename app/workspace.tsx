"use client";

import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BoxSelect,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  FileImage,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  GripVertical,
  Highlighter,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  ListTree,
  Menu,
  MousePointer2,
  PanelLeftClose,
  PenLine,
  Plus,
  Redo2,
  Search,
  Settings2,
  Shapes,
  Sparkles,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";

type Tool = "select" | "text" | "draw" | "shape" | "lasso";
type ViewMode = "notebook" | "canvas";
type SidebarTab = "files" | "pages" | "search";
type Template = "plain" | "ruled" | "grid" | "dots";

type TextBlock = {
  id: string;
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind?: "title" | "body" | "callout";
};

type Stroke = { id: string; color: string; size: number; points: { x: number; y: number }[] };
type Region = { id: string; x: number; y: number; width: number; height: number; targetNoteId: string; label: string };
type Attachment = { id: string; name: string; mime: string; dataUrl?: string; x: number; y: number; width: number };

type Page = {
  id: string;
  title: string;
  template: Template;
  blocks: TextBlock[];
  strokes: Stroke[];
  regions: Region[];
  attachments: Attachment[];
  background?: string;
};

type Note = {
  id: string;
  title: string;
  folder: string;
  pages: Page[];
  mode: ViewMode;
  font: string;
  lineHeight: number;
  updated: string;
};

type NoteLink = {
  id: string;
  sourceNoteId: string;
  sourcePageId: string;
  targetNoteId: string;
  targetPageId?: string;
  label: string;
  context: string;
};

type StoredWorkspace = { notes: Note[]; links: NoteLink[] };

const uid = () => Math.random().toString(36).slice(2, 9);
const STORAGE_KEY = "lattice-v1-workspace";

const starterWorkspace: StoredWorkspace = {
  notes: [
    {
      id: "systems-note",
      title: "A system for connected thought",
      folder: "Ideas / Knowledge systems",
      mode: "notebook",
      font: "Inter",
      lineHeight: 1.65,
      updated: "Just now",
      pages: [
        {
          id: "systems-1",
          title: "Working premise",
          template: "ruled",
          strokes: [],
          attachments: [],
          regions: [
            { id: "region-1", x: 86, y: 615, width: 310, height: 118, targetNoteId: "source-note", label: "Source material" },
          ],
          blocks: [
            { id: "block-1", kind: "title", content: "A system for connected thought", x: 82, y: 72, width: 620, height: 70 },
            {
              id: "block-2",
              kind: "body",
              content:
                "The useful unit is not the file—it is the idea. A paragraph, sketch, page region, or imported source can remain where it belongs while becoming an entrance into related material.",
              x: 82,
              y: 165,
              width: 650,
              height: 150,
            },
            {
              id: "block-3",
              kind: "callout",
              content:
                "Design principle\nKeep the surface quiet. Complexity should emerge through use: create, select, link, follow, return.",
              x: 82,
              y: 355,
              width: 650,
              height: 145,
            },
            {
              id: "block-4",
              kind: "body",
              content:
                "Every destination remembers what points to it. Back and Forward preserve the journey; References preserve the surrounding network.",
              x: 82,
              y: 560,
              width: 650,
              height: 150,
            },
          ],
        },
        {
          id: "systems-2",
          title: "Interaction model",
          template: "dots",
          strokes: [],
          regions: [],
          attachments: [],
          blocks: [
            { id: "block-5", kind: "title", content: "Interaction model", x: 82, y: 72, width: 620, height: 70 },
            {
              id: "block-6",
              kind: "body",
              content:
                "Mouse and keyboard first. Select material, press ⌘K, choose a destination, and keep thinking. The visual language stays familiar: blue means traversable.",
              x: 82,
              y: 175,
              width: 640,
              height: 170,
            },
          ],
        },
        {
          id: "systems-3",
          title: "Open questions",
          template: "grid",
          strokes: [],
          regions: [],
          attachments: [],
          blocks: [
            { id: "block-7", kind: "title", content: "Open questions", x: 82, y: 72, width: 620, height: 70 },
            {
              id: "block-8",
              kind: "body",
              content: "• How visible should lasso regions remain?\n• When should a linked excerpt update versus remain a snapshot?\n• How much structure should templates be allowed to impose?",
              x: 82,
              y: 175,
              width: 640,
              height: 210,
            },
          ],
        },
      ],
    },
    {
      id: "source-note",
      title: "Source material & excerpts",
      folder: "Research / Sources",
      mode: "notebook",
      font: "Source Serif 4",
      lineHeight: 1.7,
      updated: "12 min ago",
      pages: [
        {
          id: "source-1",
          title: "Reading notes",
          template: "plain",
          strokes: [],
          regions: [],
          attachments: [],
          blocks: [
            { id: "source-block-1", kind: "title", content: "Source material & excerpts", x: 82, y: 72, width: 640, height: 70 },
            {
              id: "source-block-2",
              kind: "body",
              content:
                "Imported documents can sit beside interpretation without losing their original context. A page, crop, or image region becomes addressable while the source remains intact.",
              x: 82,
              y: 175,
              width: 640,
              height: 170,
            },
          ],
        },
        { id: "source-2", title: "PDF excerpts", template: "plain", strokes: [], regions: [], attachments: [], blocks: [] },
      ],
    },
    {
      id: "capture-note",
      title: "Quick capture",
      folder: "Inbox",
      mode: "canvas",
      font: "Inter",
      lineHeight: 1.55,
      updated: "Yesterday",
      pages: [
        {
          id: "capture-1",
          title: "Loose thoughts",
          template: "dots",
          strokes: [],
          regions: [],
          attachments: [],
          blocks: [
            { id: "capture-block-1", kind: "callout", content: "Start anywhere. Organize when the connection becomes useful.", x: 120, y: 145, width: 390, height: 150 },
            { id: "capture-block-2", kind: "body", content: "What would make returning to this idea effortless?", x: 585, y: 380, width: 360, height: 130 },
          ],
        },
      ],
    },
  ],
  links: [
    {
      id: "link-1",
      sourceNoteId: "systems-note",
      sourcePageId: "systems-1",
      targetNoteId: "source-note",
      targetPageId: "source-1",
      label: "Source material",
      context: "Lasso region on Working premise",
    },
    {
      id: "link-2",
      sourceNoteId: "capture-note",
      sourcePageId: "capture-1",
      targetNoteId: "systems-note",
      targetPageId: "systems-1",
      label: "Connected thought",
      context: "Linked from Quick capture",
    },
  ],
};

const toolItems: { id: Tool; label: string; icon: typeof MousePointer2; key: string }[] = [
  { id: "select", label: "Select", icon: MousePointer2, key: "V" },
  { id: "text", label: "Text", icon: Type, key: "T" },
  { id: "draw", label: "Draw", icon: PenLine, key: "D" },
  { id: "shape", label: "Shape", icon: Shapes, key: "S" },
  { id: "lasso", label: "Lasso link", icon: BoxSelect, key: "L" },
];

function DrawingLayer({ strokes, active, color, size, onChange }: { strokes: Stroke[]; active: boolean; color: string; size: number; onChange: (strokes: Stroke[]) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<Stroke | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = 820 * ratio;
    canvas.height = 1060 * ratio;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, 820, 1060);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    strokes.forEach((stroke) => {
      if (stroke.points.length < 2) return;
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      stroke.points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.stroke();
    });
  }, [strokes]);

  const point = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * 820, y: ((event.clientY - rect.top) / rect.height) * 1060 };
  };

  return (
    <canvas
      ref={canvasRef}
      className={`drawing-layer ${active ? "is-active" : ""}`}
      aria-label="Drawing layer"
      onPointerDown={(event) => {
        if (!active) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drawing.current = { id: uid(), color, size, points: [point(event)] };
      }}
      onPointerMove={(event) => {
        if (!drawing.current) return;
        drawing.current.points.push(point(event));
        onChange([...strokes, { ...drawing.current }]);
      }}
      onPointerUp={() => {
        if (!drawing.current) return;
        onChange([...strokes.filter((stroke) => stroke.id !== drawing.current?.id), drawing.current]);
        drawing.current = null;
      }}
    />
  );
}

export function Workspace() {
  const [workspace, setWorkspace] = useState<StoredWorkspace>(starterWorkspace);
  const [ready, setReady] = useState(false);
  const [activeNoteId, setActiveNoteId] = useState("systems-note");
  const [activePageId, setActivePageId] = useState("systems-1");
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("files");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [tool, setTool] = useState<Tool>("select");
  const [searchQuery, setSearchQuery] = useState("");
  const [zoom, setZoom] = useState(78);
  const [saved, setSaved] = useState(true);
  const [brushColor, setBrushColor] = useState("#2d4058");
  const [brushSize, setBrushSize] = useState(3);
  const [linkModal, setLinkModal] = useState<{ rect: { x: number; y: number; width: number; height: number } } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [navHistory, setNavHistory] = useState<{ noteId: string; pageId: string }[]>([{ noteId: "systems-note", pageId: "systems-1" }]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [dragging, setDragging] = useState<{ blockId: string; offsetX: number; offsetY: number } | null>(null);
  const lassoStart = useRef<{ x: number; y: number } | null>(null);
  const [lassoRect, setLassoRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const stickerInput = useRef<HTMLInputElement>(null);
  const templateInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        try {
          const parsed = JSON.parse(stored) as StoredWorkspace;
          if (parsed.notes?.length) setWorkspace(parsed);
        } catch {
          window.localStorage.removeItem(STORAGE_KEY);
        }
      }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
        setSaved(true);
      } catch {
        setToast("Storage is full. Remove a large attachment and try again.");
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [workspace, ready]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const activeNote = workspace.notes.find((note) => note.id === activeNoteId) ?? workspace.notes[0];
  const activePage = activeNote.pages.find((page) => page.id === activePageId) ?? activeNote.pages[0];
  const incomingLinks = workspace.links.filter((link) => link.targetNoteId === activeNote.id);
  const outgoingLinks = workspace.links.filter((link) => link.sourceNoteId === activeNote.id && link.sourcePageId === activePage.id);

  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return workspace.notes;
    return workspace.notes.filter((note) => note.title.toLowerCase().includes(query) || note.folder.toLowerCase().includes(query) || note.pages.some((page) => page.blocks.some((block) => block.content.toLowerCase().includes(query))));
  }, [searchQuery, workspace.notes]);

  const updateNote = (noteId: string, updater: (note: Note) => Note) => {
    setSaved(false);
    setWorkspace((current) => ({ ...current, notes: current.notes.map((note) => (note.id === noteId ? updater(note) : note)) }));
  };

  const updatePage = (updater: (page: Page) => Page) => {
    updateNote(activeNote.id, (note) => ({ ...note, updated: "Just now", pages: note.pages.map((page) => (page.id === activePage.id ? updater(page) : page)) }));
  };

  const navigateTo = (noteId: string, pageId?: string, record = true) => {
    const note = workspace.notes.find((item) => item.id === noteId);
    if (!note) return;
    const destinationPage = pageId && note.pages.some((page) => page.id === pageId) ? pageId : note.pages[0].id;
    setActiveNoteId(noteId);
    setActivePageId(destinationPage);
    if (record) {
      const next = navHistory.slice(0, historyIndex + 1).concat({ noteId, pageId: destinationPage });
      setNavHistory(next);
      setHistoryIndex(next.length - 1);
    }
  };

  const moveHistory = (direction: -1 | 1) => {
    const nextIndex = historyIndex + direction;
    const destination = navHistory[nextIndex];
    if (!destination) return;
    setHistoryIndex(nextIndex);
    navigateTo(destination.noteId, destination.pageId, false);
  };

  const createNote = () => {
    const noteId = `note-${uid()}`;
    const pageId = `page-${uid()}`;
    const note: Note = {
      id: noteId,
      title: "Untitled note",
      folder: "Inbox",
      mode: "notebook",
      font: "Inter",
      lineHeight: 1.6,
      updated: "Just now",
      pages: [
        {
          id: pageId,
          title: "Page 1",
          template: "plain",
          strokes: [],
          regions: [],
          attachments: [],
          blocks: [
            { id: `block-${uid()}`, kind: "title", content: "Untitled note", x: 82, y: 72, width: 640, height: 72 },
            { id: `block-${uid()}`, kind: "body", content: "Start writing…", x: 82, y: 175, width: 640, height: 180 },
          ],
        },
      ],
    };
    setSaved(false);
    setWorkspace((current) => ({ ...current, notes: [note, ...current.notes] }));
    setSidebarTab("files");
    setActiveNoteId(noteId);
    setActivePageId(pageId);
    const next = navHistory.slice(0, historyIndex + 1).concat({ noteId, pageId });
    setNavHistory(next);
    setHistoryIndex(next.length - 1);
    setToast("New note created in Inbox");
  };

  const createPage = () => {
    const pageId = `page-${uid()}`;
    const page: Page = {
      id: pageId,
      title: `Page ${activeNote.pages.length + 1}`,
      template: activePage.template,
      strokes: [],
      regions: [],
      attachments: [],
      blocks: [{ id: `block-${uid()}`, kind: "body", content: "Start writing…", x: 82, y: 92, width: 640, height: 220 }],
    };
    updateNote(activeNote.id, (note) => ({ ...note, pages: [...note.pages, page], updated: "Just now" }));
    setActivePageId(pageId);
    setSidebarTab("pages");
  };

  const addTextBlock = (x: number, y: number) => {
    updatePage((page) => ({ ...page, blocks: [...page.blocks, { id: `block-${uid()}`, content: "Type here…", x, y, width: 320, height: 130, kind: "body" }] }));
    setTool("select");
  };

  const addShape = (x: number, y: number) => {
    updatePage((page) => ({ ...page, blocks: [...page.blocks, { id: `block-${uid()}`, content: "New idea", x, y, width: 230, height: 120, kind: "callout" }] }));
    setTool("select");
  };

  const handleStagePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 820;
    const y = ((event.clientY - rect.top) / rect.height) * 1060;
    if (tool === "text") addTextBlock(x, y);
    if (tool === "shape") addShape(x, y);
    if (tool === "lasso") {
      lassoStart.current = { x, y };
      setLassoRect({ x, y, width: 0, height: 0 });
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const handleStagePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 820;
    const y = ((event.clientY - rect.top) / rect.height) * 1060;
    if (lassoStart.current) {
      const start = lassoStart.current;
      setLassoRect({ x: Math.min(start.x, x), y: Math.min(start.y, y), width: Math.abs(x - start.x), height: Math.abs(y - start.y) });
    }
    if (dragging) {
      updatePage((page) => ({
        ...page,
        blocks: page.blocks.map((block) => (block.id === dragging.blockId ? { ...block, x: Math.max(10, x - dragging.offsetX), y: Math.max(10, y - dragging.offsetY) } : block)),
      }));
    }
  };

  const handleStagePointerUp = () => {
    if (lassoStart.current && lassoRect && lassoRect.width > 28 && lassoRect.height > 28) setLinkModal({ rect: lassoRect });
    lassoStart.current = null;
    setDragging(null);
    if (!linkModal) setLassoRect(null);
  };

  const createRegionLink = (targetNoteId: string) => {
    if (!linkModal) return;
    const target = workspace.notes.find((note) => note.id === targetNoteId);
    if (!target) return;
    const regionId = `region-${uid()}`;
    updatePage((page) => ({ ...page, regions: [...page.regions, { id: regionId, ...linkModal.rect, targetNoteId, label: target.title }] }));
    setWorkspace((current) => ({
      ...current,
      links: [
        ...current.links,
        {
          id: `link-${uid()}`,
          sourceNoteId: activeNote.id,
          sourcePageId: activePage.id,
          targetNoteId,
          targetPageId: target.pages[0]?.id,
          label: target.title,
          context: `Lasso region on ${activePage.title}`,
        },
      ],
    }));
    setLinkModal(null);
    setLassoRect(null);
    setTool("select");
    setToast("Linked region created");
  };

  const importFile = (file: File, asTemplate = false) => {
    if (!file) return;
    if (file.size > 1_500_000) {
      setToast("V1 keeps imports under 1.5 MB for local storage.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : undefined;
      if (asTemplate && file.type.startsWith("image/") && dataUrl) {
        updatePage((page) => ({ ...page, background: dataUrl, template: "plain" }));
        setToast("Image set as page template");
        return;
      }
      updatePage((page) => ({
        ...page,
        attachments: [...page.attachments, { id: `asset-${uid()}`, name: file.name, mime: file.type, dataUrl, x: 450, y: 590, width: 260 }],
      }));
      setToast(file.type === "application/pdf" ? "PDF placed on page" : "Image placed on page");
    };
    reader.readAsDataURL(file);
  };

  const folders = useMemo(() => {
    const grouped = new Map<string, Note[]>();
    workspace.notes.forEach((note) => {
      const root = note.folder.split(" / ")[0];
      grouped.set(root, [...(grouped.get(root) ?? []), note]);
    });
    return [...grouped.entries()];
  }, [workspace.notes]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <button className="icon-button menu-button" aria-label="Main menu"><Menu size={18} /></button>
          <div className="brand-mark"><span /><span /><span /></div>
          <strong>Lattice</strong>
          <span className="version-pill">V1</span>
        </div>

        <div className="history-controls">
          <button data-testid="back-button" className="icon-button" aria-label="Back" disabled={historyIndex === 0} onClick={() => moveHistory(-1)}><ArrowLeft size={17} /></button>
          <button data-testid="forward-button" className="icon-button" aria-label="Forward" disabled={historyIndex >= navHistory.length - 1} onClick={() => moveHistory(1)}><ArrowRight size={17} /></button>
        </div>

        <nav className="breadcrumbs" aria-label="Current location">
          <button>My workspace</button><ChevronRight size={14} />
          {activeNote.folder.split(" / ").map((part) => <span className="crumb-part" key={part}><button onClick={() => { setSidebarTab("files"); setToast(`${part} folder selected`); }}>{part}</button><ChevronRight size={14} /></span>)}
          <button className="current-crumb">{activeNote.title}</button>
          <ChevronRight size={14} />
          <button className="page-crumb">{activePage.title}</button>
        </nav>

        <div className="top-actions">
          <div className={`save-state ${saved ? "is-saved" : ""}`}><span />{saved ? "Saved locally" : "Saving…"}</div>
          <button className="icon-button" aria-label="Help"><CircleHelp size={18} /></button>
          <button className="icon-button" aria-label="Settings"><Settings2 size={18} /></button>
          <div className="avatar" aria-label="Local profile">GG</div>
        </div>
      </header>

      <section className="commandbar">
        <button className="icon-button sidebar-toggle" aria-label="Toggle sidebar" onClick={() => setSidebarOpen((open) => !open)}>{sidebarOpen ? <PanelLeftClose size={18} /> : <ListTree size={18} />}</button>
        <div className="global-search">
          <Search size={17} />
          <input aria-label="Search workspace" value={searchQuery} onFocus={() => setSidebarTab("search")} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search notes, pages, and material…" />
          <kbd>⌘ K</kbd>
        </div>
        <div className="command-divider" />
        <button className="command-icon" aria-label="Undo" title="Undo"><Undo2 size={17} /></button>
        <button className="command-icon" aria-label="Redo" title="Redo"><Redo2 size={17} /></button>
        <div className="command-divider" />
        <select aria-label="Font" value={activeNote.font} onChange={(event) => updateNote(activeNote.id, (note) => ({ ...note, font: event.target.value }))}>
          <option>Inter</option><option>Source Serif 4</option><option>Georgia</option><option>Monospace</option>
        </select>
        <button className="format-button"><strong>B</strong></button>
        <button className="format-button italic">I</button>
        <button className="format-button underline">U</button>
        <button className="format-button"><Highlighter size={16} /></button>
        <div className="command-divider" />
        <select aria-label="Line spacing" value={activeNote.lineHeight} onChange={(event) => updateNote(activeNote.id, (note) => ({ ...note, lineHeight: Number(event.target.value) }))}>
          <option value="1.4">Compact</option><option value="1.6">Comfortable</option><option value="1.8">Spacious</option>
        </select>
        <div className="command-spacer" />
        <div className="mode-switch" aria-label="View mode">
          <button className={activeNote.mode === "notebook" ? "active" : ""} onClick={() => updateNote(activeNote.id, (note) => ({ ...note, mode: "notebook" }))}><BookOpen size={16} />Notebook</button>
          <button className={activeNote.mode === "canvas" ? "active" : ""} onClick={() => updateNote(activeNote.id, (note) => ({ ...note, mode: "canvas" }))}><LayoutGrid size={16} />Canvas</button>
        </div>
      </section>

      <div className={`workspace-grid ${sidebarOpen ? "with-sidebar" : ""} ${rightOpen ? "with-inspector" : ""}`}>
        {sidebarOpen && (
          <aside className="left-panel">
            <div className="side-tabs" role="tablist" aria-label="Workspace panels">
              <button className={sidebarTab === "files" ? "active" : ""} onClick={() => setSidebarTab("files")}><Folder size={15} />Files</button>
              <button className={sidebarTab === "pages" ? "active" : ""} onClick={() => setSidebarTab("pages")}><StickyNote size={15} />Pages</button>
              <button className={sidebarTab === "search" ? "active" : ""} onClick={() => setSidebarTab("search")}><Search size={15} />Search</button>
            </div>

            {sidebarTab === "files" && (
              <div className="panel-content file-panel">
                <div className="panel-heading"><div><span className="eyebrow">Workspace</span><h2>My notes</h2></div><button data-testid="new-note-button" className="square-add" aria-label="New note" onClick={createNote}><FilePlus2 size={17} /></button></div>
                <div className="file-tree">
                  {folders.map(([folder, notes]) => (
                    <div className="folder-group" key={folder}>
                      <div className="folder-row"><ChevronDown size={14} /><FolderOpen size={16} /><span>{folder}</span><small>{notes.length}</small></div>
                      {notes.map((note) => (
                        <button data-testid={`note-${note.id}`} className={`note-row ${note.id === activeNote.id ? "active" : ""}`} key={note.id} onClick={() => navigateTo(note.id)}>
                          <FileText size={15} /><span><strong>{note.title}</strong><small>{note.updated}</small></span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
                <button className="new-note-wide" onClick={createNote}><Plus size={16} />New note</button>
              </div>
            )}

            {sidebarTab === "pages" && (
              <div className="panel-content page-panel">
                <div className="panel-heading"><div><span className="eyebrow">{activeNote.pages.length} pages</span><h2>Page overview</h2></div><button data-testid="new-page-button" className="square-add" aria-label="Add page" onClick={createPage}><Plus size={17} /></button></div>
                <div className="thumbnail-list">
                  {activeNote.pages.map((page, index) => (
                    <button data-testid={`page-${page.id}`} className={`page-thumbnail-wrap ${page.id === activePage.id ? "active" : ""}`} key={page.id} onClick={() => { setActivePageId(page.id); navigateTo(activeNote.id, page.id); }}>
                      <span className="page-index">{String(index + 1).padStart(2, "0")}</span>
                      <div className={`page-thumbnail template-${page.template}`}>
                        <div className="thumb-title">{page.blocks.find((block) => block.kind === "title")?.content ?? page.title}</div>
                        <div className="thumb-lines"><i /><i /><i /><i /></div>
                        {!!page.attachments.length && <ImageIcon size={12} />}
                      </div>
                      <span className="thumb-name">{page.title}</span>
                    </button>
                  ))}
                </div>
                <button className="new-page-card" onClick={createPage}><Plus size={17} /><span><strong>Add page</strong><small>Uses the current template</small></span></button>
              </div>
            )}

            {sidebarTab === "search" && (
              <div className="panel-content search-panel">
                <div className="panel-heading"><div><span className="eyebrow">{searchResults.length} results</span><h2>{searchQuery ? `“${searchQuery}”` : "All material"}</h2></div></div>
                <div className="search-results">
                  {searchResults.map((note) => (
                    <button key={note.id} onClick={() => navigateTo(note.id)}><FileText size={16} /><span><strong>{note.title}</strong><small>{note.folder}</small></span><ChevronRight size={15} /></button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}

        <section className={`note-workspace mode-${activeNote.mode}`}>
          <div className="tool-rail" aria-label="Note tools">
            {toolItems.map((item) => {
              const Icon = item.icon;
              return <button data-testid={`tool-${item.id}`} key={item.id} className={tool === item.id ? "active" : ""} onClick={() => setTool(item.id)} aria-label={item.label} title={`${item.label} (${item.key})`}><Icon size={19} /><span>{item.key}</span></button>;
            })}
            <div className="tool-divider" />
            <button aria-label="Import PDF or image" title="Import PDF or image" onClick={() => stickerInput.current?.click()}><Upload size={19} /></button>
            <button aria-label="Create link" title="Create link"><Link2 size={19} /></button>
          </div>

          {tool === "draw" && (
            <div className="brush-popover">
              <span>Brush</span>
              {['#2d4058', '#2166d1', '#d2553f', '#c8892f'].map((color) => <button key={color} aria-label={`Brush color ${color}`} className={brushColor === color ? "active" : ""} style={{ background: color }} onClick={() => setBrushColor(color)} />)}
              <input aria-label="Brush size" type="range" min="1" max="12" value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} />
            </div>
          )}

          <input ref={stickerInput} hidden type="file" accept="image/png,image/jpeg,application/pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) importFile(file); event.currentTarget.value = ""; }} />
          <input ref={templateInput} hidden type="file" accept="image/png,image/jpeg" onChange={(event) => { const file = event.target.files?.[0]; if (file) importFile(file, true); event.currentTarget.value = ""; }} />

          <div className="surface-scroll">
            <div className="surface-heading">
              <div>
                <input className="note-title-input" aria-label="Note title" value={activeNote.title} onChange={(event) => updateNote(activeNote.id, (note) => ({ ...note, title: event.target.value }))} />
                <div className="note-meta"><span>{activePage.title}</span><span>•</span><span>{activeNote.mode === "notebook" ? `Page ${activeNote.pages.findIndex((page) => page.id === activePage.id) + 1} of ${activeNote.pages.length}` : "Infinite canvas"}</span><span>•</span><span>{activePage.blocks.reduce((sum, block) => sum + block.content.trim().split(/\s+/).length, 0)} words</span></div>
              </div>
              <div className="surface-actions"><button onClick={() => setRightOpen((open) => !open)}><Link2 size={15} />References <span>{incomingLinks.length}</span></button><button aria-label="More note actions"><Menu size={17} /></button></div>
            </div>

            <div className="canvas-wrap" style={{ ['--zoom' as string]: zoom / 100 }}>
              <div
                data-testid="note-stage"
                className={`page-stage template-${activePage.template} tool-${tool}`}
                style={{
                  backgroundImage: activePage.background ? `linear-gradient(rgba(255,255,255,.24),rgba(255,255,255,.24)), url(${activePage.background})` : undefined,
                  fontFamily: activeNote.font === "Monospace" ? "var(--font-geist-mono)" : activeNote.font,
                  lineHeight: activeNote.lineHeight,
                }}
                onPointerDown={handleStagePointerDown}
                onPointerMove={handleStagePointerMove}
                onPointerUp={handleStagePointerUp}
              >
                <DrawingLayer strokes={activePage.strokes} active={tool === "draw"} color={brushColor} size={brushSize} onChange={(strokes) => updatePage((page) => ({ ...page, strokes }))} />

                {activePage.blocks.map((block) => (
                  <div
                    className={`note-block kind-${block.kind ?? "body"}`}
                    key={block.id}
                    style={{ left: block.x, top: block.y, width: block.width, minHeight: block.height }}
                    onPointerDown={(event) => event.stopPropagation()}
                  >
                    <button
                      className="block-drag-handle"
                      aria-label="Move text block"
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        const stage = event.currentTarget.closest('.page-stage')?.getBoundingClientRect();
                        if (!stage) return;
                        const x = ((event.clientX - stage.left) / stage.width) * 820;
                        const y = ((event.clientY - stage.top) / stage.height) * 1060;
                        setDragging({ blockId: block.id, offsetX: x - block.x, offsetY: y - block.y });
                      }}
                    ><GripVertical size={14} /></button>
                    <textarea
                      aria-label={`${block.kind ?? "Text"} block`}
                      value={block.content}
                      onChange={(event) => updatePage((page) => ({ ...page, blocks: page.blocks.map((item) => item.id === block.id ? { ...item, content: event.target.value } : item) }))}
                    />
                  </div>
                ))}

                {activePage.attachments.map((attachment) => (
                  <div className="attachment-card" key={attachment.id} style={{ left: attachment.x, top: attachment.y, width: attachment.width }}>
                    {attachment.mime.startsWith("image/") && attachment.dataUrl ? (
                      // Imported images are local data URLs, so the framework image optimizer is not applicable.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={attachment.dataUrl} alt={attachment.name} />
                    ) : <div className="pdf-preview"><FileText size={34} /><span>PDF</span></div>}
                    <div><FileImage size={14} /><span title={attachment.name}>{attachment.name}</span><button aria-label={`Remove ${attachment.name}`} onClick={() => updatePage((page) => ({ ...page, attachments: page.attachments.filter((item) => item.id !== attachment.id) }))}><X size={13} /></button></div>
                  </div>
                ))}

                {activePage.regions.map((region) => (
                  <button
                    className="linked-region"
                    key={region.id}
                    style={{ left: region.x, top: region.y, width: region.width, height: region.height }}
                    onClick={(event) => { event.stopPropagation(); navigateTo(region.targetNoteId); }}
                    aria-label={`Open linked material: ${region.label}`}
                  ><span><Link2 size={13} />{region.label}</span></button>
                ))}

                {lassoRect && <div className="lasso-preview" style={{ left: lassoRect.x, top: lassoRect.y, width: lassoRect.width, height: lassoRect.height }} />}

                {outgoingLinks.length > 0 && (
                  <div className="page-connections">
                    <span>Continue through</span>
                    {outgoingLinks.map((link) => <button key={link.id} onClick={() => navigateTo(link.targetNoteId, link.targetPageId)}><Link2 size={13} />{link.label}<ArrowRight size={13} /></button>)}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="zoom-controls">
            <button aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(45, value - 10))}><ZoomOut size={15} /></button>
            <button className="zoom-value" onClick={() => setZoom(78)}>{zoom}%</button>
            <button aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(130, value + 10))}><ZoomIn size={15} /></button>
          </div>
        </section>

        {rightOpen && (
          <aside className="right-panel">
            <div className="inspector-tabs"><button className="active">References</button><button>Properties</button><button aria-label="Close inspector" onClick={() => setRightOpen(false)}><X size={16} /></button></div>
            <div className="inspector-scroll">
              <section className="inspector-section">
                <div className="inspector-heading"><span>Linked from</span><small>{incomingLinks.length}</small></div>
                {incomingLinks.length ? incomingLinks.map((link) => {
                  const source = workspace.notes.find((note) => note.id === link.sourceNoteId);
                  return <button className="reference-card" key={link.id} onClick={() => navigateTo(link.sourceNoteId, link.sourcePageId)}><div><FileText size={15} /><span>{source?.title}</span></div><p>{link.context}</p><small>{source?.folder}<ArrowRight size={12} /></small></button>;
                }) : <div className="empty-references"><Link2 size={19} /><p>No notes point here yet.</p><span>Lasso material or use ⌘K to make a connection.</span></div>}
              </section>

              <section className="inspector-section">
                <div className="inspector-heading"><span>Links on this page</span><small>{outgoingLinks.length}</small></div>
                {outgoingLinks.map((link) => <button className="outgoing-row" key={link.id} onClick={() => navigateTo(link.targetNoteId, link.targetPageId)}><Link2 size={14} /><span><strong>{link.label}</strong><small>{link.context}</small></span><ChevronRight size={14} /></button>)}
              </section>

              <section className="inspector-section settings-section">
                <div className="inspector-heading"><span>Page setup</span></div>
                <label>Template<select value={activePage.template} onChange={(event) => updatePage((page) => ({ ...page, template: event.target.value as Template, background: undefined }))}><option value="plain">Plain</option><option value="ruled">Ruled</option><option value="grid">Grid</option><option value="dots">Dotted</option></select></label>
                <button className="secondary-action" onClick={() => templateInput.current?.click()}><ImageIcon size={15} />Use image as template</button>
                {activePage.background && <button className="remove-background" onClick={() => updatePage((page) => ({ ...page, background: undefined }))}><Trash2 size={14} />Remove custom template</button>}
              </section>

              <section className="inspector-section local-card">
                <div className="local-icon"><Sparkles size={18} /></div>
                <div><strong>Local by design</strong><p>Your V1 workspace is saved only in this browser on this computer.</p></div>
              </section>
            </div>
          </aside>
        )}
      </div>

      {linkModal && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => { setLinkModal(null); setLassoRect(null); }}>
          <div className="link-modal" role="dialog" aria-modal="true" aria-labelledby="link-dialog-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-icon"><Link2 size={20} /></div>
            <div className="modal-copy"><span className="eyebrow">Lasso selection</span><h2 id="link-dialog-title">Link this region</h2><p>Choose where this selected material should lead.</p></div>
            <button className="modal-close" aria-label="Close" onClick={() => { setLinkModal(null); setLassoRect(null); }}><X size={17} /></button>
            <div className="modal-search"><Search size={16} /><input autoFocus placeholder="Search notes and pages…" /></div>
            <div className="link-targets">
              {workspace.notes.filter((note) => note.id !== activeNote.id).map((note) => <button key={note.id} onClick={() => createRegionLink(note.id)}><FileText size={17} /><span><strong>{note.title}</strong><small>{note.folder} · {note.pages.length} pages</small></span><ArrowRight size={15} /></button>)}
            </div>
            <button className="create-target" onClick={() => { createNote(); setLinkModal(null); setLassoRect(null); }}><Plus size={16} />Create a new note instead</button>
          </div>
        </div>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
