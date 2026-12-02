import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { suggestShadedRegions, type ShadedRaster, type ShadedRect } from "../app/template-shaded-regions";

async function rasterSvg(width: number, height: number, body: string, background = "#faf8f1"): Promise<ShadedRaster> {
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${background}"/>${body}</svg>`);
  const decoded = await sharp(svg).png().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) };
}

const closeRect = (actual: ShadedRect, expected: ShadedRect) => Math.abs(actual.x - expected.x) <= 2 && Math.abs(actual.y - expected.y) <= 2 && Math.abs(actual.width - expected.width) <= 2 && Math.abs(actual.height - expected.height) <= 2;

describe("flat shaded template regions", () => {
  it("finds large cards while ignoring the page background and tiny decoration", async () => {
    const pixels = await rasterSvg(1000, 800, `<rect x="100" y="100" width="320" height="130" rx="12" fill="#f5dfa0"/><rect x="560" y="100" width="320" height="130" rx="12" fill="#a8cad6"/><rect x="100" y="320" width="780" height="330" rx="18" fill="#eee8d7"/><circle cx="900" cy="50" r="8" fill="#222"/>`);
    const regions = suggestShadedRegions(pixels);
    expect(regions).toHaveLength(3);
    expect(regions.every((region) => region.selected === false && region.confidence >= .55 && region.confidence <= .68)).toBe(true);
    expect(regions.map((region) => region.occupied)).toEqual([undefined, undefined, undefined]);
    expect(regions.every((region) => [
      { x: 100, y: 100, width: 320, height: 130 }, { x: 560, y: 100, width: 320, height: 130 }, { x: 100, y: 320, width: 780, height: 330 },
    ].some((expected) => closeRect(region.occupied ?? region.rect, expected)))).toBe(true);
  });

  it("reserves a high contrast label on the left of a colored card", async () => {
    const pixels = await rasterSvg(900, 500, `<rect x="80" y="100" width="740" height="180" rx="10" fill="#f5dfa0"/><text x="110" y="170" font-family="Arial" font-size="30" fill="#222">Subject:</text>`);
    const [region] = suggestShadedRegions(pixels);
    expect(region.occupied).toBeDefined();
    expect(region.reasons).toContain("Reserved printed label area");
    expect(region.rect.x).toBeGreaterThan(200);
    expect(region.rect.width).toBeLessThan(650);
  });

  it("composites transparent pixels over white before classifying a shaded region", async () => {
    const pixels = await rasterSvg(600, 400, `<rect x="80" y="90" width="440" height="220" fill="#7f9faf" fill-opacity=".55"/>`, "transparent");
    const regions = suggestShadedRegions(pixels);
    expect(regions).toHaveLength(1);
    expect(regions[0].fill.r).toBeGreaterThan(170);
    expect(regions[0].fill.b).toBeGreaterThan(regions[0].fill.g);
  });

  it("keeps colored table headers out while retaining borderless writing cards", async () => {
    const pixels = await rasterSvg(1000, 800, `<rect x="100" y="90" width="360" height="80" fill="#a8cad6" stroke="#222" stroke-width="4"/><rect x="460" y="90" width="440" height="80" fill="#f5dfa0" stroke="#222" stroke-width="4"/><rect x="100" y="220" width="360" height="180" rx="12" fill="#f5dfa0"/><rect x="460" y="220" width="440" height="180" rx="12" fill="#a8cad6"/><rect x="100" y="460" width="800" height="240" rx="18" fill="#eee8d7"/>`);
    const regions = suggestShadedRegions(pixels);
    expect(regions).toHaveLength(3);
    expect(regions.every((region) => region.rect.width > 150 && region.rect.height > 30)).toBe(true);
    expect(regions.every((region) => region.reasons.includes("Large near-uniform shaded region"))).toBe(true);
  });

  it("splits a tall shaded card below separated printed headings", async () => {
    const pixels = await rasterSvg(800, 1000, `<rect x="120" y="80" width="560" height="840" rx="140" fill="#eee8d7"/><text x="220" y="220" font-family="Arial" font-size="30" fill="#222">Top priorities</text><text x="220" y="500" font-family="Arial" font-size="30" fill="#222">Call + email</text><text x="220" y="760" font-family="Arial" font-size="30" fill="#222">Next week</text>`);
    const regions = suggestShadedRegions(pixels);
    expect(regions).toHaveLength(3);
    expect(regions.every((region) => region.reasons.includes("Split below separated printed heading"))).toBe(true);
    expect(regions[0].rect.y).toBeGreaterThan(200);
    expect(regions[0].rect.y + regions[0].rect.height).toBeLessThan(regions[1].rect.y);
  });
});
