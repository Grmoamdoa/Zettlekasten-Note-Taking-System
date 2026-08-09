import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the Lattice workspace", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Lattice — Connected notes and canvases<\/title>/i);
  assert.match(html, /A system for connected thought/);
  // The current documented sheet behavior keeps this element mounted so the
  // edge-proximity reveal works immediately after hydration; CSS starts it
  // visually auto-hidden on the dashboard.
  assert.match(html, /<aside[^>]*class="[^"]*left-panel[^"]*is-autohide[^"]*"[^>]*aria-label="Workspace"/);
  assert.match(html, /aria-label="Toggle sidebar"/);
  assert.match(html, /References/);
  assert.match(html, /Ruled notebook/);
  assert.match(html, /Canvas board/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("keeps the complete local-first V1 capabilities wired", async () => {
  const [workspace, model, storage, page, layout, packageJson, hosting, styles] = await Promise.all([
    readFile(new URL("../app/workspace.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/workspace-model.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/workspace-storage.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(storage, /indexedDB/);
  assert.match(storage, /exportPortable/);
  assert.match(storage, /importPortable/);
  assert.match(model, /ObjectRef/);
  assert.match(model, /undoHistory/);
  assert.match(model, /trashPage/);
  assert.match(workspace, /DrawingLayer/);
  assert.match(workspace, /createLink/);
  assert.match(workspace, /incomingLinks/);
  assert.match(workspace, /page-thumbnail/);
  assert.match(workspace, /application\/pdf/);
  assert.match(workspace, /PdfPreview/);
  assert.match(workspace, /RichTextBlock/);
  assert.match(workspace, /infinite-canvas-area/);
  assert.match(workspace, /data-testid="back-button"/);
  assert.match(workspace, /data-testid="new-note-button"/);
  assert.match(page, /<Workspace \/>/);
  assert.match(layout, /Lattice — Connected notes/);
  assert.match(layout, /\/og-canvases\.png/);
  assert.match(packageJson, /"lucide-react"/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  const hostingConfig = JSON.parse(hosting);
  assert.match(hostingConfig.project_id, /^appgprj_/);
  assert.equal(hostingConfig.d1, null);
  assert.equal(hostingConfig.r2, null);
  assert.match(styles, /\.dashboard-workspace \{[^}]*background:\s*var\(--paper\)/s);
  assert.match(styles, /\.format-button \{[^}]*display:\s*grid;[^}]*place-items:\s*center;[^}]*padding:\s*0;[^}]*line-height:\s*1;/s);
  assert.match(styles, /\.format-button svg \{[^}]*display:\s*block;/s);
  assert.match(styles, /\.rich-editor ul, \.rich-editor ol \{[^}]*padding-inline-start:[^}]*list-style-position:\s*outside;/s);
  assert.match(styles, /\.rich-editor ul \{[^}]*list-style-type:\s*disc;/s);
  assert.match(styles, /\.rich-editor ol \{[^}]*list-style-type:\s*decimal;/s);
  assert.match(styles, /\.rich-editor li \{[^}]*min-height:\s*1\.2em;/s);
  assert.match(styles, /\.dashboard-lead-grid \{[^}]*grid-template-columns:/s);
  assert.match(styles, /@media \(max-width:\s*1100px\)[\s\S]*\.dashboard-library-grid/s);
  assert.match(styles, /--link:\s*#2463d4/);
  assert.match(styles, /\.pdf-peek-preview \.pdf-canvas-wrap canvas \{[^}]*width:\s*100%;[^}]*height:\s*100%;[^}]*object-fit:\s*cover/s);
  assert.match(styles, /\.link-peek-media \{[^}]*overflow:\s*auto;[^}]*overscroll-behavior:\s*contain/s);
  assert.match(styles, /\.path-dialog \.path-scroll \{[^}]*overflow-y:\s*auto;[^}]*overflow-x:\s*hidden/s);
  assert.match(styles, /\.path-dialog \.weave-list \{[^}]*max-height:\s*none;[^}]*overflow:\s*visible/s);
  assert.match(styles, /\.path-dialog\.production-path-rail \.location-slot::before, \.path-dialog\.production-path-rail \.route-slot::before \{[^}]*display:\s*none/s);
  assert.match(styles, /\.path-dialog\.navigation-trace-popover\.production-path-rail\.is-single-trail\s*\{[^}]*grid-template-rows:\s*auto minmax\(0,1fr\)/s);
  assert.match(styles, /\.path-dialog\.production-path-rail \.production-saved-station\s*\{[^}]*width:\s*calc\(100% \+ var\(--production-saved-node-size\) \/ 2\)/s);
  assert.match(styles, /\.path-dialog\.production-path-rail \.production-saved-station \.station-copy strong\s*\{[^}]*overflow-wrap:\s*anywhere[^}]*white-space:\s*normal/s);
  assert.match(styles, /\.production-path-rail \.station-copy \.station-page-number\s*\{[^}]*color:\s*#777[^}]*font-size:\s*10px/s);
  assert.match(styles, /\.path-dialog\.production-path-rail \.production-saved-station \.station-copy\s*\{[^}]*align-content:\s*start/s);
  assert.match(styles, /\.focus-preview-scroll-extent \{[^}]*display:\s*block;[^}]*pointer-events:\s*none/s);
  assert.match(styles, /\.focus-preview-page \{[^}]*position:\s*absolute;[^}]*top:\s*0;[^}]*left:\s*0/s);
  assert.match(styles, /\.attachment-card > \.pdf-object \{[^}]*display:\s*grid;[^}]*align-items:\s*stretch/s);
  assert.doesNotMatch(styles, /\.attachment-card > div \{[^}]*display:\s*flex/s);
  assert.match(styles, /\.pdf-canvas-wrap \{[^}]*place-items:\s*center;[^}]*background:\s*#fff/s);
  assert.match(styles, /\.pdf-canvas-wrap canvas \{[^}]*position:\s*absolute;[^}]*inset:\s*0;[^}]*min-width:\s*0;[^}]*min-height:\s*0;[^}]*object-fit:\s*contain;[^}]*background:\s*#fff/s);
  assert.match(styles, /\.pdf-page-template \.pdf-canvas-wrap canvas \{[^}]*object-fit:\s*fill/s);
  assert.match(styles, /\.pdf-full-view \.pdf-canvas-wrap \{[^}]*padding:\s*0;[^}]*place-items:\s*center;[^}]*background:\s*#fff/s);
  assert.match(styles, /\.pdf-full-view \.pdf-canvas-wrap canvas \{[^}]*object-fit:\s*contain;[^}]*box-shadow:\s*none/s);
  assert.match(styles, /\.pdf-object \{[^}]*height:\s*calc\(100% - 28px\)/s);
  assert.doesNotMatch(styles, /\.attachment-card > div:last-child/);
  assert.match(styles, /\.workspace-menu \{[^}]*gap:\s*0;/s);
  assert.match(styles, /\.workspace-menu button \{[^}]*height:\s*31px;/s);
  assert.doesNotMatch(styles, /\.wrap-preference/);
  assert.doesNotMatch(workspace, /Wrap text around overlaps/);
  assert.match(styles, /\.topbar:hover, \.topbar:focus-within \{[^}]*width:\s*max-content;[^}]*padding:\s*3px 5px;/s);
  assert.match(styles, /@media \(max-width:\s*1050px\)[\s\S]*?\.right-panel \{[^}]*position:\s*fixed;[^}]*width:\s*min\(320px, calc\(100vw - 32px\)\)/s);
  assert.match(styles, /@media \(max-width:\s*1200px\)[\s\S]*?\.navigation-cluster \{[^}]*right:\s*max\(76px, 8vw\);[^}]*width:\s*auto;/s);
  assert.match(styles, /\.app-shell:has\(\.topbar:hover\) \.navigation-cluster, \.app-shell:has\(\.topbar:focus-within\) \.navigation-cluster \{[^}]*right:\s*min\(200px, 46vw\);/s);
  assert.match(styles, /@media \(max-width:\s*620px\)[\s\S]*?\.path-dialog\.navigation-trace-popover \{[^}]*position:\s*fixed;[^}]*right:\s*8px;[^}]*left:\s*8px;/s);
  assert.match(workspace, /const inRevealZone = event\.clientX <= 48/);
  assert.doesNotMatch(workspace, /sidebarRevealTimerRef/);
  assert.match(styles, /\.left-panel\.is-autohide \{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none/s);
  assert.doesNotMatch(styles, /\.topbar > \.menu-button \{[^}]*position:\s*absolute;/s);
  assert.match(styles, /\.rich-editor \{[^}]*overflow:\s*clip;/s);
  assert.match(styles, /\.drawing-layer\.has-links \{[^}]*pointer-events:\s*none;/s);
  assert.match(styles, /\.mode-canvas \.drawing-layer \{[^}]*z-index:\s*13;/s);
  assert.match(styles, /\.mode-canvas \.note-block \{[^}]*z-index:\s*14;/s);
  assert.match(styles, /\.mode-canvas \.note-block \{[^}]*background:\s*transparent;[^}]*box-shadow:\s*none;/s);
  assert.match(styles, /\.mode-canvas \.note-block\[data-text-box-state="selected"\], \.mode-canvas \.note-block\[data-text-box-state="editing"\] \{[^}]*background:\s*transparent;/s);
  assert.doesNotMatch(styles, /\.path-dialog \.route-station::before \{[^}]*border:\s*2px solid currentColor/s);
  assert.match(styles, /\.tool-lasso \.note-object, \.tool-draw \.note-object, \.tool-text \.note-object, \.tool-shape \.note-object \{[^}]*pointer-events:\s*none;/s);
  assert.match(styles, /\.tool-delete \.drawing-layer \{[^}]*pointer-events:\s*none;/s);
  assert.match(styles, /\.drawing-layer \.delete-stroke-target \{[^}]*pointer-events:\s*stroke;/s);
  assert.match(styles, /\.filmstrip-pages \{[^}]*overflow-x:\s*auto;/s);
  assert.match(styles, /\.mode-notebook \.page-filmstrip\.is-proximity-visible, \.mode-notebook \.page-filmstrip:focus-within \{[^}]*pointer-events:\s*none;/s);
  assert.match(styles, /\.page-filmstrip \.filmstrip-page, \.page-filmstrip \.filmstrip-navigation button \{[^}]*pointer-events:\s*auto;/s);
  assert.match(styles, /\.page-stage\.has-bitmap-template \{[^}]*background-size:\s*100% 100%;[^}]*background-position:\s*left top;[^}]*background-repeat:\s*no-repeat;/s);
});
