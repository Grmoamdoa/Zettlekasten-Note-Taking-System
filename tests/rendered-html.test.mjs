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
  const [workspace, applicationSettings, model, storage, page, layout, packageJson, hosting, styles] = await Promise.all([
    readFile(new URL("../app/workspace.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/application-settings.tsx", import.meta.url), "utf8"),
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
  assert.match(styles, /\.text-align-control \{[^}]*display:\s*inline-flex;[^}]*border:\s*1px solid var\(--line\);/s);
  assert.match(styles, /\.rich-editor ul, \.rich-editor ol \{[^}]*padding-inline-start:[^}]*list-style-position:\s*outside;/s);
  assert.match(styles, /\.rich-editor ul \{[^}]*list-style-type:\s*disc;/s);
  assert.match(styles, /\.rich-editor ol \{[^}]*list-style-type:\s*decimal;/s);
  assert.match(styles, /\.rich-editor ol:not\(ol ol\) \{[^}]*counter-reset:\s*lattice-major-point;/s);
  assert.match(styles, /\.rich-editor ol:not\(ol ol\) > li > ol > li::before \{[^}]*content:\s*counter\(lattice-major-point\) counter\(lattice-minor-point, lower-alpha\) "\.";[^}]*right:\s*calc\(100% \+ \.35em\);/s);
  assert.match(styles, /\.rich-editor ol:not\(ol ol\) > li > ol > li > ol > li::before \{[^}]*counter\(lattice-detail-point, lower-roman\)/s);
  assert.match(styles, /\.rich-editor li \{[^}]*min-height:\s*1\.2em;/s);
  assert.match(styles, /\.note-block \{[^}]*min-height:\s*32px;/s);
  assert.match(styles, /\.note-block\.primitive-shape \{[^}]*min-height:\s*60px;/s);
  assert.match(styles, /\.dashboard-lead-grid \{[^}]*grid-template-columns:/s);
  assert.match(styles, /@media \(max-width:\s*1100px\)[\s\S]*\.dashboard-library-grid/s);
  assert.match(styles, /--link:\s*#2463d4/);
  assert.match(styles, /\.pdf-peek-preview \.pdf-canvas-wrap canvas \{[^}]*width:\s*100%;[^}]*height:\s*100%;[^}]*object-fit:\s*cover/s);
  assert.match(styles, /\.link-peek-media \{[^}]*overflow:\s*auto;[^}]*overscroll-behavior:\s*contain/s);
  assert.match(styles, /\.link-peek-resize-handle \{[^}]*width:\s*28px;[^}]*display:\s*grid;[^}]*cursor:\s*nwse-resize;/s);
  assert.match(workspace, /className="link-peek-resize-handle"[^>]*><MoveDiagonal2 size=\{14\}/s);
  assert.match(styles, /\.path-dialog \.path-scroll \{[^}]*overflow-y:\s*auto;[^}]*overflow-x:\s*hidden/s);
  assert.match(styles, /\.path-dialog \.weave-list \{[^}]*max-height:\s*none;[^}]*overflow:\s*visible/s);
  assert.match(styles, /\.path-dialog\.production-path-rail \.location-slot::before, \.path-dialog\.production-path-rail \.route-slot::before \{[^}]*display:\s*none/s);
  assert.match(styles, /\.path-dialog\.navigation-trace-popover\.production-path-rail\.is-single-trail\s*\{[^}]*height:\s*auto;[^}]*grid-template-rows:\s*auto minmax\(0,1fr\)/s);
  assert.match(styles, /\.path-dialog\.navigation-trace-popover\.production-path-rail\.is-compact-trail\s*\{[^}]*width:\s*min\(540px,[^}]*grid-template-rows:\s*auto auto;/s);
  assert.match(styles, /\.path-dialog\.production-path-rail\.is-compact-trail \.lane-headings\s*\{[^}]*display:\s*none;/s);
  assert.match(styles, /\.path-dialog\.navigation-trace-popover\.production-path-rail\.is-single-trail \.production-rail-list\s*\{[^}]*padding:\s*8px 0 22px;/s);
  assert.match(styles, /\.path-dialog\.production-path-rail \.lane-headings\s*\{[^}]*--path-heading-icon-size:\s*15\.6px;[^}]*font-size:\s*10\.8px;/s);
  assert.match(styles, /\.path-dialog\.production-path-rail \.lane-headings span:first-child\s*\{[^}]*left:\s*calc\(var\(--production-filesystem-x\) - var\(--path-heading-icon-size\) \/ 2\)/s);
  assert.match(styles, /\.path-dialog\.production-path-rail \.lane-headings span:last-child\s*\{[^}]*left:\s*calc\(var\(--production-saved-x\) - var\(--path-heading-icon-size\) \/ 2\)/s);
  assert.match(styles, /\.path-dialog\.production-path-rail \.attachment-bridge::before\s*\{[^}]*display:\s*none/s);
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
  assert.doesNotMatch(styles, /\.workspace-menu \{[^}]*position:\s*fixed;/s);
  assert.match(styles, /\.workspace-menu button \{[^}]*height:\s*var\(--ui-menu-item-height\);[^}]*font-size:\s*var\(--ui-label-size\);/s);
  assert.match(styles, /\.topbar\.is-menu-open \{[^}]*width:\s*var\(--ui-menu-width\);[^}]*max-height:\s*calc\(100dvh - 40px\);[^}]*overflow-y:\s*auto;/s);
  assert.match(styles, /\.topbar > \.menu-button \{[^}]*position:\s*absolute;[^}]*top:\s*0;[^}]*right:\s*0;/s);
  assert.match(styles, /\.topbar\.is-menu-open > \.top-actions \{[^}]*margin-left:\s*auto;[^}]*padding-right:\s*var\(--ui-topbar-button-size\);[^}]*opacity:\s*1;[^}]*transition:\s*none;/s);
  assert.doesNotMatch(styles, /\.topbar\.is-menu-open > \.top-actions::after/);
  assert.match(styles, /\.topbar > \.menu-button:hover \{[^}]*background:\s*transparent;/s);
  assert.match(styles, /\.topbar > \.menu-button:focus-visible \{[^}]*outline-offset:\s*-4px;[^}]*border-radius:\s*999px;/s);
  assert.doesNotMatch(styles, /\.topbar \{[^}]*transition:[^;]*(?:width|max-height)/s);
  assert.doesNotMatch(styles, /\.topbar \{[^}]*transition:[^;]*border-radius/s);
  assert.match(styles, /\.topbar\.is-menu-open \{[^}]*box-shadow:\s*0 15px 40px rgba\(25,25,25,\.18\);/s);
  assert.match(styles, /\.topbar-surface \{[^}]*right:\s*0;[^}]*z-index:\s*0;[^}]*width:\s*var\(--ui-topbar-size\);[^}]*height:\s*var\(--ui-topbar-size\);[^}]*background:\s*rgba\(252,252,252,\.98\);/s);
  assert.match(styles, /\.topbar\.is-menu-open > \.topbar-surface \{[^}]*width:\s*100%;[^}]*height:\s*100%;[^}]*border-radius:\s*12px;/s);
  assert.doesNotMatch(styles, /topbar-menu-unfold|workspace-menu-content-in|topbar-actions-in/);
  assert.match(workspace, /className=\{`topbar ui-chrome \$\{workspaceMenuOpen \? "is-menu-open"/s);
  assert.match(workspace, /<span className="topbar-surface" aria-hidden="true" \/>/s);
  assert.match(workspace, /const openWorkspaceMenuFromHover = \(\) => \{[\s\S]*?setWorkspaceMenuOpen\(true\);/s);
  assert.match(workspace, /const closeWorkspaceMenuAfterHover = \(\) => \{[\s\S]*?window\.setTimeout[\s\S]*?setWorkspaceMenuOpen\(false\);[\s\S]*?\}, 90\);/s);
  assert.match(workspace, /onMouseEnter=\{openWorkspaceMenuFromHover\} onMouseLeave=\{closeWorkspaceMenuAfterHover\}/s);
  assert.doesNotMatch(styles, /\.wrap-preference/);
  assert.doesNotMatch(workspace, /Wrap text around overlaps/);
  assert.match(styles, /\.topbar:not\(\.is-menu-open\):hover \{[^}]*border-radius:\s*999px;/s);
  assert.match(styles, /\.topbar:not\(\.is-menu-open\):has\(\.top-actions :focus-visible\) \{[^}]*width:\s*max-content;[^}]*padding:\s*3px calc\(var\(--ui-topbar-button-size\) \+ 5px\) 3px 5px;/s);
  assert.match(styles, /@media \(max-width:\s*1050px\)[\s\S]*?\.right-panel \{[^}]*position:\s*fixed;[^}]*width:\s*min\(var\(--ui-panel-width\), calc\(100vw - 32px\)\)/s);
  assert.match(styles, /@media \(max-width:\s*1200px\)[\s\S]*?\.navigation-cluster \{[^}]*right:\s*max\(76px, 8vw\);[^}]*width:\s*auto;/s);
  assert.doesNotMatch(styles, /\.bottom-navigation\.workspace-sheet-open \.navigation-cluster \{[^}]*left:/s);
  assert.match(workspace, /constrainNavigationAroundSheet\(\{[\s\S]*?naturalLeft:\s*naturalRect\.left,[\s\S]*?sheetRight:\s*sheetRect\.right/s);
  assert.match(styles, /\.app-shell:has\(\.topbar:hover\) \.navigation-cluster, \.app-shell:has\(\.topbar:focus-within\) \.navigation-cluster \{[^}]*right:\s*min\(200px, 46vw\);/s);
  assert.match(styles, /@media \(max-width:\s*620px\)[\s\S]*?\.path-dialog\.navigation-trace-popover \{[^}]*position:\s*fixed;[^}]*right:\s*8px;[^}]*left:\s*8px;/s);
  assert.match(workspace, /const inRevealZone = event\.clientX <= 48/);
  assert.match(workspace, /Most active/);
  assert.doesNotMatch(workspace, />Last edited</);
  assert.match(workspace, /mostActiveNote\(workspace, activeNote\.id\)/);
  assert.doesNotMatch(workspace, /sidebarRevealTimerRef/);
  assert.match(styles, /\.left-panel\.is-autohide \{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none/s);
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
  assert.match(styles, /\.page-filmstrip \{[^}]*gap:\s*16px;/s);
  assert.match(styles, /\.mode-notebook \.page-filmstrip\.is-proximity-visible, \.mode-notebook \.page-filmstrip:focus-within \{[^}]*pointer-events:\s*none;/s);
  assert.match(styles, /\.page-filmstrip \.filmstrip-page, \.page-filmstrip \.filmstrip-navigation button \{[^}]*pointer-events:\s*auto;/s);
  assert.match(styles, /\.page-stage\.has-bitmap-template \{[^}]*background-size:\s*100% 100%;[^}]*background-position:\s*left top;[^}]*background-repeat:\s*no-repeat;/s);
  assert.match(styles, /\.continuous-pages-wrap \{[^}]*display:\s*grid;[^}]*gap:\s*calc\(28px \* var\(--zoom\)\);/s);
  assert.doesNotMatch(styles, /\.(?:canvas-wrap|continuous-pages-wrap) \{[^}]*min-width:\s*820px;/s);
  assert.match(styles, /\.continuous-page-wrap \{[^}]*height:\s*calc\(1060px \* var\(--zoom\)\);[^}]*position:\s*relative;/s);
  assert.match(styles, /\.notebook-scroll \{[^}]*padding-inline:\s*max\(18px, calc\(\(100% - \(820px \* var\(--zoom\)\)\) \/ 2\)\);[^}]*scrollbar-gutter:\s*stable both-edges;/s);
  assert.doesNotMatch(styles, /@media \(max-width:\s*760px\)[\s\S]*?\.canvas-wrap \{[^}]*margin-left:/s);
  assert.match(styles, /@media print \{[\s\S]*?\.app-shell > :not\(\.note-pdf-export\) \{[^}]*display:\s*none !important;[\s\S]*?\.note-pdf-page \{[^}]*width:\s*820px;[^}]*height:\s*1060px;/s);
  assert.match(workspace, /activeNote\.continuousPageScroll \? "is-continuous"/s);
  assert.match(workspace, /Infinite scroll through pages/);
  assert.match(workspace, /Export note as PDF/);
  assert.match(workspace, /pdfExportNote\.pages\.map/);
  assert.match(workspace, /FILMSTRIP_HIDE_HORIZONTAL_DISTANCE = 8/);
  assert.match(workspace, /document\.addEventListener\("pointermove", updateFilmstripProximity\)/s);
  assert.match(workspace, /CONTINUOUS_PAGE_OVERSCROLL_THRESHOLD = 234/);
  assert.match(workspace, /CONTINUOUS_PAGE_OVERSCROLL_ARM_DELAY = 90/);
  assert.match(workspace, /CONTINUOUS_PAGE_OVERSCROLL_GESTURE_PAUSE = 180/);
  assert.match(workspace, /A flick that begins above the end remains ineligible/);
  assert.match(workspace, /deltaY >= previousDelta \* 1\.35/);
  assert.match(workspace, /continuousPageOverscrollSawDecayAtEndRef/);
  assert.match(workspace, /deltaY >= previousDelta \* 2\.2/);
  assert.match(workspace, /underlying pull instruction cannot flash/);
  assert.match(workspace, /Keep scrolling to add a page/);
  assert.match(styles, /\.continuous-page-pull-ring \{[^}]*conic-gradient\(var\(--blue\) var\(--pull-progress\)/s);
  assert.match(workspace, /<main className="app-shell" data-ui-size=\{uiSize\} data-theme=\{colorTheme\}/s);
  assert.match(workspace, /className="[^"]*ui-chrome[^"]*"/s);
  assert.match(styles, /\.app-shell\[data-ui-size="compact"\]\s*\{[\s\S]*--ui-topbar-size:\s*36px;[\s\S]*--ui-label-size:\s*8px;[\s\S]*--ui-menu-item-height:\s*25px;/s);
  assert.match(styles, /\.app-shell\[data-ui-size="large"\]\s*\{[\s\S]*--ui-topbar-size:\s*52px;[\s\S]*--ui-label-size:\s*16\.25px;[\s\S]*--ui-menu-width:\s*242px;[\s\S]*--ui-menu-item-height:\s*41px;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\]\s*\{[\s\S]*--ink:\s*#f1f2f4;[\s\S]*--paper:\s*#17181b;[\s\S]*color-scheme:\s*dark;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.page-stage\s*\{[^}]*--ink:\s*#171717;[^}]*--link:\s*#2463d4;/s);
  assert.match(workspace, /colorTheme === "dark" && !activePage\.backgroundAssetId \? "dark-page" : ""/s);
  assert.match(workspace, /\["#2d4058", "#000", "#000000", "#111", "#111111", "#171717", "#242424"\]\.includes\(stroke\.color\.toLowerCase\(\)\) \? "var\(--default-stroke, #2d4058\)" : stroke\.color/s);
  assert.match(workspace, /colorTheme === "dark" && color === "#2d4058" \? "#f1f2f4" : color/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.page-stage\.dark-page,[\s\S]*--default-stroke:\s*#f1f2f4;[\s\S]*background-color:\s*#1b1e23;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.page-stage\.dark-page \.shape-primitive \{\s*color:\s*#f1f2f4;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.brush-popover \{[^}]*background:\s*#25282d;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.link-peek \{[^}]*border-color:\s*#454951;[^}]*color:\s*var\(--ink\);[^}]*background:\s*#202227;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.focus-preview-page\.dark-page \{[^}]*color:\s*#e2e4e8;[^}]*background-color:\s*#1b1e23;/s);
  assert.match(workspace, /darkMode=\{colorTheme === "dark"\}/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.page-stage\.dark-page \.rich-editor::selection,[^}]*background:\s*rgba\(130,173,255,\.38\);/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.page-stage\.dark-page \.rich-editor \{[^}]*caret-color:\s*#fff;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.bottom-history \.history-bauble:disabled \{[^}]*color:\s*#7f858f;[^}]*background:\s*#25282d;[^}]*opacity:\s*1;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.bottom-navigation \.breadcrumbs > svg \{[^}]*color:\s*var\(--ink-soft\);/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.bottom-navigation \.breadcrumbs button \{[^}]*color:\s*var\(--ink\);/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.explorer-pathbar nav button\.current \{[^}]*color:\s*var\(--ink\);[^}]*background:\s*#2b2e34;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.explorer-view-toggle \{[^}]*border-color:\s*var\(--line\);[^}]*background:\s*#25282d;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.explorer-view-toggle button\.active \{[^}]*color:\s*var\(--ink\);[^}]*background:\s*#303744;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.clear-workspace-icon \{[^}]*color:\s*#ef9187;[^}]*background:\s*#3b2527;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.clear-workspace-details \{[^}]*border-color:\s*#56363a;[^}]*color:\s*#d6b6b2;[^}]*background:\s*#2b2326;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.clear-workspace-details strong \{[^}]*color:\s*#ffaaa1;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.clear-workspace-error \{[^}]*color:\s*#ffaaa1;[^}]*background:\s*#3b2527;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.workspace-menu button \{[^}]*color:\s*var\(--ink\);/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] :is\(\.folder-row \.explorer-name strong,[^}]*\) \{[^}]*color:\s*var\(--ink\);/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.inspector-heading \{[^}]*color:\s*var\(--ink-soft\);/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.explorer-action-menu button \{[^}]*color:\s*var\(--ink\);/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] :is\(\.pdf-viewer-modal, \.media-viewer-modal\) \{[^}]*border-color:\s*#454951;[^}]*background:\s*#181a1e;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.pdf-full-view \.pdf-canvas-wrap \{[^}]*color-scheme:\s*dark;[^}]*background:\s*#14161a;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.pdf-full-view \.pdf-canvas-wrap canvas \{[^}]*color-scheme:\s*light;[^}]*background:\s*#fff;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] :is\(\.pdf-fit-controls, \.pdf-zoom-controls, \.media-viewer-zoom\) \{[^}]*border-color:\s*#454951;[^}]*background:\s*#292c31;/s);
  assert.match(styles, /\.pdf-fit-controls \{[^}]*right:\s*160px;[^}]*top:\s*4px;/s);
  assert.doesNotMatch(styles, /\.pdf-fit-controls \{[^}]*left:\s*48px;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.media-viewer-scroll \{[^}]*background:\s*#14161a;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] :is\(\.zoom-trigger, \.zoom-popover\) \{[^}]*color:\s*var\(--ink\);[^}]*background:\s*#25282d;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] :is\(\.command-drag-handle, \.command-collapse, \.commandbar select, \.font-size-control, \.font-size-control input\) \{[^}]*color:\s*var\(--ink\);/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.commandbar select option \{[^}]*color-scheme:\s*dark;[^}]*color:\s*var\(--ink\);[^}]*-webkit-text-fill-color:\s*var\(--ink\);[^}]*background:\s*#25282d;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.commandbar \.format-button:disabled \{[^}]*color:\s*var\(--ink\);[^}]*opacity:\s*1;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.left-panel :is\([^}]*\.side-tabs button,[^}]*\.workspace-locations button,[^}]*\.note-row small,[^}]*\.search-results small,[^}]*\.explorer-name small,[^}]*\) \{\s*color:\s*var\(--ink\);\s*\}/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.left-panel \.workspace-sheet-search input::placeholder \{\s*color:\s*var\(--ink\);\s*opacity:\s*1;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.navigation-trace-trigger \{[^}]*border-color:\s*var\(--line\)\s*!important;[^}]*color:\s*var\(--ink\)\s*!important;[^}]*background:\s*#25282d\s*!important;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.path-dialog :is\(\.route-selector, \.lane-headings, \.production-rail-stage, \.production-rail-stage-scroll\) \{[^}]*border-color:\s*var\(--line\);[^}]*background:\s*#202329;/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.path-dialog :is\(\.production-location-copy strong, \.production-location-association \.location-copy strong, \.production-saved-station \.station-copy strong\) \{\s*color:\s*var\(--ink\);/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.path-dialog\.production-path-rail \.weave-station\.is-current \.production-saved-station \.station-copy strong \{\s*color:\s*var\(--ink\);/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.path-dialog \.production-saved-station > \.icon \{[^}]*color:\s*var\(--link\);[^}]*background:\s*#25282d;/s);
  assert.doesNotMatch(styles, /\.app-shell[^{}]*\{[^{}]*\b(?:zoom|transform)\s*:/s);
  assert.doesNotMatch(styles, /\.rich-editor[^{}]*\{[^{}]*var\(--ui-/s);
  assert.doesNotMatch(styles, /\.canvas-world[^{}]*\{[^{}]*var\(--ui-/s);
  assert.match(styles, /\.ui-chrome \.panel-heading h2 \{[^}]*font-size:\s*calc\(var\(--ui-label-size\)/s);
  assert.match(styles, /\.ui-chrome \.dashboard-hero h1 \{[^}]*font-size:\s*var\(--ui-dashboard-hero-title-size\)/s);
  assert.match(styles, /\.ui-chrome \.dashboard-panel \{[^}]*padding:\s*var\(--ui-dashboard-panel-padding\)/s);
  assert.match(styles, /\.topbar \.icon-button > svg, \.topbar \.menu-button > svg \{[^}]*width:\s*var\(--ui-topbar-icon-size\);[^}]*height:\s*var\(--ui-topbar-icon-size\)/s);
  assert.match(styles, /\.application-settings-size-card\.active:focus-visible \{[^}]*outline:\s*1px solid #777;[^}]*outline-offset:\s*2px;/s);
  assert.match(styles, /\.application-settings-modal \{[^}]*width:\s*min\(1080px, calc\(100vw - 32px\)\);[^}]*height:\s*min\(690px, calc\(100vh - 32px\)\);/s);
  assert.match(styles, /#settings-panel-interface \{[^}]*width:\s*min\(720px, 100%\);/s);
  assert.doesNotMatch(styles, /\.application-settings-modal\.is-toolbar-settings/);
  assert.doesNotMatch(applicationSettings, /is-toolbar-settings/);
  assert.match(styles, /\.application-settings-toolbar-control:has\(input:checked\) \{[^}]*border-color:\s*#b9c9df;[^}]*background:\s*#eef3fa;/s);
  assert.match(styles, /\.application-settings-toolbar-control:has\(input:focus-visible\) \{[^}]*outline:\s*2px solid var\(--focus-ring\);[^}]*outline-offset:\s*2px;/s);
  assert.match(styles, /\.application-settings-toolbar-control input \{[^}]*position:\s*absolute;[^}]*width:\s*1px;[^}]*clip-path:\s*inset\(50%\);/s);
  assert.match(styles, /\.app-shell\[data-theme="dark"\] \.application-settings-toolbar-control:has\(input:checked\) \{[^}]*border-color:\s*#526078;[^}]*background:\s*#303744;/s);
  assert.doesNotMatch(styles, /\.application-settings-toolbar-control:has\(input:checked\) \{[^}]*box-shadow:\s*inset/s);
  assert.match(applicationSettings, /className="commandbar application-settings-toolbar-preview-bar"/);
  assert.match(applicationSettings, /className="commandbar-content"/);
  assert.match(applicationSettings, /className="command-divider"/);
  assert.match(applicationSettings, /className="font-size-control"/);
  assert.match(applicationSettings, /className="color-control"/);
  assert.doesNotMatch(styles, /\.application-settings-toolbar-preview-bar[^}]*background:/s);
  assert.match(styles, /\.application-settings-toolbar-preview-bar\.commandbar \{[^}]*position:\s*absolute;[^}]*inset:\s*50% auto auto 50%;[^}]*transform:\s*translate\(-50%, -50%\);/s);
});
