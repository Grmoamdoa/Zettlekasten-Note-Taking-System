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
  assert.match(html, /<title>Lattice — Connected notes<\/title>/i);
  assert.match(html, /A system for connected thought/);
  assert.match(html, /My notes/);
  assert.match(html, />Pages</);
  assert.match(html, /References/);
  assert.match(html, /Notebook/);
  assert.match(html, /Canvas/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("keeps the core V1 capabilities wired", async () => {
  const [workspace, page, layout, packageJson, hosting] = await Promise.all([
    readFile(new URL("../app/workspace.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8"),
  ]);

  assert.match(workspace, /localStorage\.setItem/);
  assert.match(workspace, /DrawingLayer/);
  assert.match(workspace, /createRegionLink/);
  assert.match(workspace, /incomingLinks/);
  assert.match(workspace, /page-thumbnail/);
  assert.match(workspace, /accept="image\/png,image\/jpeg,application\/pdf"/);
  assert.match(workspace, /data-testid="back-button"/);
  assert.match(workspace, /data-testid="new-note-button"/);
  assert.match(page, /<Workspace \/>/);
  assert.match(layout, /Lattice — Connected notes/);
  assert.match(layout, /\/og\.png/);
  assert.match(packageJson, /"lucide-react"/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  const hostingConfig = JSON.parse(hosting);
  assert.match(hostingConfig.project_id, /^appgprj_/);
  assert.equal(hostingConfig.d1, null);
  assert.equal(hostingConfig.r2, null);
});
