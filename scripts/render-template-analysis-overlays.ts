import { mkdir, readdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { analyzeRasterPixels, canonicalRectToSource } from "../app/template-analysis";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "tests", "fixtures", "template-analysis");
const output = join(root, "outputs", "template-analysis-overlays");
await mkdir(output, { recursive: true });

for (const file of (await readdir(fixtures)).filter((name) => name.endsWith(".png"))) {
  const input = join(fixtures, file);
  const decoded = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const source = { width: decoded.info.width, height: decoded.info.height };
  const result = analyzeRasterPixels({ ...source, data: new Uint8ClampedArray(decoded.data) }, source);
  const rectangles = result.suggestions.map((suggestion, index) => {
    const field = canonicalRectToSource(suggestion.field.rect, source);
    const color = suggestion.selected ? "#00a86b" : "#f08a24";
    const width = Math.max(1, Math.min(source.width / 350, 4));
    return `<rect x="${field.x}" y="${field.y}" width="${field.width}" height="${field.height}" fill="${color}" fill-opacity=".055" stroke="${color}" stroke-width="${width}"/><text x="${field.x + width * 2}" y="${field.y + Math.max(9, width * 4)}" fill="${color}" font-family="Arial,sans-serif" font-size="${Math.max(8, Math.min(15, source.width / 115))}">${index + 1}</text>`;
  }).join("");
  const bannerHeight = Math.max(24, Math.round(source.height * .022));
  const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${source.width}" height="${source.height}"><rect x="0" y="0" width="${source.width}" height="${bannerHeight}" fill="#10231d" fill-opacity=".9"/><text x="${Math.max(8, bannerHeight * .35)}" y="${bannerHeight * .7}" fill="white" font-family="Arial,sans-serif" font-size="${bannerHeight * .46}">${result.suggestions.length} suggested fields - green accepted, orange review</text>${rectangles}</svg>`);
  const destination = join(output, file.replace(/\.png$/, "-overlay.png"));
  await sharp(input).composite([{ input: overlay }]).png({ compressionLevel: 9 }).toFile(destination);
  console.log(`${file}: ${result.suggestions.length} fields -> ${destination}`);
}
