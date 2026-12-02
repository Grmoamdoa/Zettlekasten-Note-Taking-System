import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { analyzeRasterPixels } from "../app/template-analysis";
import { formatUnifiedFieldSuggestions } from "../app/template-suggestion-layout";

const fixtureDirectory = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "template-analysis", "future-random");
const manifest = JSON.parse(await readFile(join(fixtureDirectory, "manifest.json"), "utf8")) as Array<{
  name: string;
  width: number;
  height: number;
  aspectRatio: number;
  description: string;
}>;

describe("future random template fixture corpus", () => {
  it("contains five reproducible backgrounds with deliberately varied aspect ratios", () => {
    expect(manifest).toHaveLength(5);
    expect(new Set(manifest.map((entry) => entry.aspectRatio)).size).toBe(5);
    expect(manifest.map((entry) => entry.name)).toEqual([
      "portrait-journal",
      "landscape-week-board",
      "square-habit-tracker",
      "legal-project-intake",
      "dark-meeting-grid",
    ]);
  });

  for (const entry of manifest) {
    it(`analyzes ${entry.name} and supports unified text-block suggestions`, async () => {
      const decoded = await sharp(join(fixtureDirectory, `${entry.name}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      expect(decoded.info.width).toBe(entry.width);
      expect(decoded.info.height).toBe(entry.height);

      const analysis = analyzeRasterPixels({
        width: decoded.info.width,
        height: decoded.info.height,
        data: new Uint8ClampedArray(decoded.data),
      });
      const grouped = formatUnifiedFieldSuggestions(analysis.suggestions);

      expect(analysis.suggestions.length).toBeGreaterThanOrEqual(5);
      expect(analysis.suggestions.some((suggestion) => suggestion.selected)).toBe(true);
      expect(grouped.length).toBeGreaterThan(0);
      expect(grouped.every((suggestion) => suggestion.field.rect.width > 0 && suggestion.field.rect.height > 0)).toBe(true);
    });
  }
});
