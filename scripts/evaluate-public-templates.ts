import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { analyzeRasterPixels, canonicalRectToSource, type SourceRect } from "../app/template-analysis";

const exec = promisify(execFile);
const root = resolve(import.meta.dirname, "..");
const publicDir = join(root, "outputs", "template-universality", "public");
const renderedDir = join(root, "outputs", "template-universality", "rendered");
const reportPath = join(root, "outputs", "template-universality", "public-template-analysis.json");

type Fixture = {
  id: string;
  sourceUrl: string;
  pdf: string;
  expected: Array<{ id: string; label: string; rect: SourceRect }>;
};

// These are independently described semantic writing regions from visual review
// of the rendered pages. They intentionally do not mirror detector output.
const fixtures: Fixture[] = [
  {
    id: "vertex42-weekly-planner",
    sourceUrl: "https://www.vertex42.com/calendars/pdfs/printable-weekly-planner.pdf",
    pdf: "vertex42-weekly-planner.pdf",
    expected: [
      { id: "week-of", label: "Week of date line", rect: { x: 218, y: 115, width: 397, height: 39 } },
      { id: "notes", label: "Notes writing area", rect: { x: 87, y: 195, width: 327, height: 371 } },
      { id: "priority", label: "Prioritized task list", rect: { x: 87, y: 588, width: 327, height: 523 } },
      { id: "people", label: "People to call", rect: { x: 87, y: 1134, width: 327, height: 371 } },
      { id: "monday", label: "Monday schedule", rect: { x: 444, y: 195, width: 322, height: 371 } },
      { id: "tuesday", label: "Tuesday schedule", rect: { x: 444, y: 615, width: 322, height: 395 } },
      { id: "wednesday", label: "Wednesday schedule", rect: { x: 444, y: 1061, width: 322, height: 445 } },
      { id: "thursday", label: "Thursday schedule", rect: { x: 785, y: 195, width: 348, height: 371 } },
      { id: "friday", label: "Friday schedule", rect: { x: 785, y: 615, width: 348, height: 395 } },
      { id: "saturday", label: "Saturday schedule", rect: { x: 785, y: 1061, width: 348, height: 222 } },
      { id: "sunday", label: "Sunday schedule", rect: { x: 785, y: 1307, width: 348, height: 199 } },
    ],
  },
  {
    id: "adobe-weekly-to-do-list",
    sourceUrl: "https://www.adobe.com/content/dam/dx-dc/us/en/acrobat/guides/to-do-list-template/download/Adobe-Acrobat-Template_Weekly-To-Do-List_UE.pdf",
    pdf: "adobe-weekly-to-do-list.pdf",
    expected: [
      { id: "monday", label: "Monday checklist", rect: { x: 72, y: 324, width: 381, height: 214 } },
      { id: "tuesday", label: "Tuesday checklist", rect: { x: 544, y: 324, width: 381, height: 214 } },
      { id: "wednesday", label: "Wednesday checklist", rect: { x: 72, y: 633, width: 381, height: 214 } },
      { id: "thursday", label: "Thursday checklist", rect: { x: 544, y: 633, width: 381, height: 214 } },
      { id: "friday", label: "Friday checklist", rect: { x: 72, y: 943, width: 381, height: 214 } },
      { id: "weekend", label: "Weekend checklist", rect: { x: 544, y: 943, width: 381, height: 214 } },
      { id: "top-priorities", label: "Top priorities freeform area", rect: { x: 1075, y: 310, width: 449, height: 240 } },
      { id: "call-email", label: "Call and email freeform area", rect: { x: 1075, y: 620, width: 449, height: 240 } },
      { id: "next-week", label: "Next week freeform area", rect: { x: 1075, y: 930, width: 449, height: 195 } },
    ],
  },
  {
    id: "cornell-notes-template",
    sourceUrl: "https://bpb-us-e1.wpmucdn.com/sites.northeastern.edu/dist/7/7597/files/2024/08/Cornell-Notes-Template-4.pdf",
    pdf: "cornell-notes-template.pdf",
    expected: [
      { id: "subject", label: "Subject entry", rect: { x: 112, y: 189, width: 580, height: 72 } },
      { id: "date", label: "Date entry", rect: { x: 707, y: 189, width: 357, height: 72 } },
      { id: "cue-words", label: "Cue words column", rect: { x: 112, y: 387, width: 258, height: 892 } },
      { id: "notes", label: "Notes column", rect: { x: 370, y: 387, width: 693, height: 892 } },
      { id: "summary", label: "Summary area", rect: { x: 120, y: 1325, width: 943, height: 280 } },
    ],
  },
];

const overlap = (a: SourceRect, b: SourceRect) => {
  const x = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  const intersection = x * y;
  return intersection / Math.max(1, a.width * a.height + b.width * b.height - intersection);
};

type FixtureResult = { id: string; sourceUrl: string; rendered: string; source: { width: number; height: number }; detectedCount: number; selectedCount: number; expected: Array<{ id: string; label: string; rect: SourceRect; bestIoU: number; coverage: number; candidateCount: number; covered: boolean }> };
const fixtureResults: FixtureResult[] = [];

await mkdir(publicDir, { recursive: true });
await mkdir(renderedDir, { recursive: true });

for (const fixture of fixtures) {
  const pdfPath = join(publicDir, fixture.pdf);
  try { await readFile(pdfPath); } catch {
    const response = await fetch(fixture.sourceUrl);
    if (!response.ok) throw new Error(`Failed to fetch ${fixture.sourceUrl}: ${response.status}`);
    await writeFile(pdfPath, Buffer.from(await response.arrayBuffer()));
  }
  const prefix = join(renderedDir, `${fixture.id}-1`);
  await exec("pdftoppm", ["-f", "1", "-l", "1", "-singlefile", "-png", "-r", "144", pdfPath, prefix]);
  const pngPath = `${prefix}.png`;
  const decoded = await sharp(pngPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const source = { width: decoded.info.width, height: decoded.info.height };
  const analysis = analyzeRasterPixels({ ...source, data: new Uint8ClampedArray(decoded.data) }, source);
  const detected = analysis.suggestions.map((suggestion) => canonicalRectToSource(suggestion.field.rect, source));
  const expected = fixture.expected.map((region) => {
    const best = Math.max(0, ...detected.map((candidate) => overlap(region.rect, candidate)));
    // Exact union area: overlapping candidates must not inflate coverage.
    const clipped = detected.map(candidate => ({
      x: Math.max(region.rect.x, candidate.x), y: Math.max(region.rect.y, candidate.y),
      right: Math.min(region.rect.x + region.rect.width, candidate.x + candidate.width),
      bottom: Math.min(region.rect.y + region.rect.height, candidate.y + candidate.height),
    })).filter(r => r.right > r.x && r.bottom > r.y);
    const xs = [...new Set(clipped.flatMap(r => [r.x, r.right]))].sort((a,b) => a-b);
    let unionArea = 0;
    for (let i = 1; i < xs.length; i++) {
      const bands = clipped.filter(r => r.x < xs[i] && r.right > xs[i-1]).sort((a,b) => a.y-b.y);
      let end = -Infinity; let height = 0;
      for (const band of bands) { height += Math.max(0, band.bottom - Math.max(end,band.y)); end = Math.max(end,band.bottom); }
      unionArea += (xs[i]-xs[i-1]) * height;
    }
    const coverage = unionArea / Math.max(1, region.rect.width * region.rect.height);
    const candidateCount = detected.filter((candidate) => {
      const x = Math.max(0, Math.min(region.rect.x + region.rect.width, candidate.x + candidate.width) - Math.max(region.rect.x, candidate.x));
      const y = Math.max(0, Math.min(region.rect.y + region.rect.height, candidate.y + candidate.height) - Math.max(region.rect.y, candidate.y));
      return x * y / Math.max(1, candidate.width * candidate.height) >= 0.5;
    }).length;
    return { ...region, bestIoU: Number(best.toFixed(3)), coverage: Number(coverage.toFixed(3)), candidateCount, covered: coverage >= 0.35 && (best >= 0.25 || candidateCount >= 3) };
  });
  const detectedSvg = detected.map((rect, index) => `<rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" fill="#168a54" fill-opacity=".05" stroke="#168a54" stroke-width="2"/><text x="${rect.x + 3}" y="${rect.y + 13}" fill="#168a54" font-size="12">D${index + 1}</text>`).join("");
  const expectedSvg = fixture.expected.map((region) => `<rect x="${region.rect.x}" y="${region.rect.y}" width="${region.rect.width}" height="${region.rect.height}" fill="#c72c41" fill-opacity=".04" stroke="#c72c41" stroke-width="3" stroke-dasharray="8 5"/><text x="${region.rect.x + 4}" y="${region.rect.y + 17}" fill="#c72c41" font-size="14">E:${region.id}</text>`).join("");
  const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${source.width}" height="${source.height}">${expectedSvg}${detectedSvg}</svg>`);
  await sharp(pngPath).composite([{ input: overlay }]).png().toFile(join(renderedDir, `${fixture.id}-overlay.png`));
  fixtureResults.push({ id: fixture.id, sourceUrl: fixture.sourceUrl, rendered: pngPath, source, detectedCount: detected.length, selectedCount: analysis.suggestions.filter(s => s.selected).length, expected });
}

await writeFile(reportPath, JSON.stringify({ generatedAt: new Date().toISOString(), fixtures: fixtureResults }, null, 2) + "\n");
console.log(`Wrote ${reportPath}`);
for (const result of fixtureResults) console.log(`${result.id}: ${result.detectedCount} detections; ${result.expected.filter((entry) => entry.covered).length}/${result.expected.length} semantic regions covered`);
