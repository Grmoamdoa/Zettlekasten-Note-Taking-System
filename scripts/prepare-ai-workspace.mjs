import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PAGE_WIDTH = 820;
const PAGE_HEIGHT = 1060;
const PAGE_BOTTOM_MARGIN = 20;

const CONTRACT = {
  version: 1,
  purpose: "Machine-readable instructions for an AI generating an importable Lattice workspace from this reference file.",
  generatorInstructions: [
    "Treat the user's message as a description of the workspace they want; do not require them to specify technical fields or repeat this contract.",
    "Use this file as the structural reference and replace its example subject matter with the workspace the user requested.",
    "Return one downloadable, uncompressed JSON file with a .lattice extension.",
    "Preserve the portable wrapper and this complete aiWorkspaceContract object in the returned file.",
    "Validate every generated record against the rules below before returning the file.",
  ],
  page: { width: PAGE_WIDTH, height: PAGE_HEIGHT },
  textBlocks: {
    requiredFields: ["fontSize", "lineHeight", "overflow"],
    requiredOverflow: "shrink",
    minimumFontSize: 12,
  },
  rules: [
    "Keep every notebook block inside the 820 by 1060 page.",
    "Do not overlap notebook text blocks.",
    "Use explicit fontSize and lineHeight values and overflow=shrink on every text block.",
    "Create another page instead of making text illegibly small.",
    "Keep this aiWorkspaceContract object in the returned file so Lattice can preflight the import.",
  ],
};

const typography = {
  title: { fontSize: 40, lineHeight: 1.08 },
  body: { fontSize: 16, lineHeight: 1.45 },
  callout: { fontSize: 15, lineHeight: 1.45 },
  shape: { fontSize: 15, lineHeight: 1.45 },
};

export function prepareAiWorkspace(portable) {
  if (!portable || portable.format !== "lattice-workspace" || portable.formatVersion !== 1) {
    throw new Error("Input is not a format-version-1 Lattice workspace");
  }
  if (!portable.workspace || !Array.isArray(portable.workspace.notes)) {
    throw new Error("Input does not contain workspace notes");
  }

  const workspace = structuredClone(portable.workspace);
  for (const note of workspace.notes) {
    if (!Array.isArray(note.pages)) throw new Error(`Note ${String(note.id)} has no pages array`);
    for (const page of note.pages) {
      if (!Array.isArray(page.blocks)) throw new Error(`Page ${String(page.id)} has no blocks array`);
      for (const block of page.blocks) {
        const defaults = typography[block.kind] ?? typography.body;
        block.fontSize = Number.isFinite(block.fontSize) ? block.fontSize : defaults.fontSize;
        block.lineHeight = Number.isFinite(block.lineHeight) ? block.lineHeight : defaults.lineHeight;
        block.overflow = "shrink";
        if (note.mode !== "notebook") continue;
        if (![block.x, block.y, block.width, block.height].every(Number.isFinite)) {
          throw new Error(`Block ${String(block.id)} has invalid geometry`);
        }
        if (block.x < 0 || block.y < 0 || block.x + block.width > PAGE_WIDTH) {
          throw new Error(`Block ${String(block.id)} is outside the notebook's horizontal bounds`);
        }
        const availableHeight = PAGE_HEIGHT - PAGE_BOTTOM_MARGIN - block.y;
        if (availableHeight < 60) throw new Error(`Block ${String(block.id)} has no usable room on its notebook page`);
        block.height = Math.min(block.height, availableHeight);
      }
    }
  }

  return {
    format: portable.format,
    formatVersion: portable.formatVersion,
    schemaVersion: portable.schemaVersion,
    exportedAt: portable.exportedAt,
    aiWorkspaceContract: CONTRACT,
    workspace,
    attachments: portable.attachments,
  };
}

async function main() {
  const [inputArgument, outputArgument] = process.argv.slice(2);
  if (!inputArgument || !outputArgument) {
    throw new Error("Usage: node scripts/prepare-ai-workspace.mjs <input.lattice> <output.lattice>");
  }
  const inputPath = resolve(inputArgument);
  const outputPath = resolve(outputArgument);
  const portable = JSON.parse(await readFile(inputPath, "utf8"));
  await writeFile(outputPath, `${JSON.stringify(prepareAiWorkspace(portable), null, 2)}\n`, "utf8");
  process.stdout.write(`Prepared ${outputPath}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
