/**
 * Finds large, flat colour regions in raster notebook templates.
 *
 * This is intentionally a separate signal from line detection. A coloured
 * card often has no reliable rule to trace, while text and antialiased edges
 * make a generic connected component detector too eager. The detector keeps
 * only dominant, near-uniform colour components and reports them for review;
 * callers can merge the suggestions with other analysis signals.
 */

export type ShadedRaster = { width: number; height: number; data: Uint8ClampedArray };
export type ShadedRect = { x: number; y: number; width: number; height: number };
export type ShadedRegionSuggestion = {
  rect: ShadedRect;
  occupied?: ShadedRect;
  fill: { r: number; g: number; b: number };
  confidence: number;
  selected: boolean;
  reasons: string[];
};

type Colour = { r: number; g: number; b: number };
type Component = { key: number; colour: Colour; pixels: number; minX: number; minY: number; maxX: number; maxY: number };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const luminance = (colour: Colour) => colour.r * .2126 + colour.g * .7152 + colour.b * .0722;
const distance = (left: Colour, right: Colour) => Math.hypot(left.r - right.r, left.g - right.g, left.b - right.b);
const bucketSize = 8;
const bucket = (value: number) => Math.max(0, Math.min(31, Math.round(value / bucketSize)));
const keyFor = (r: number, g: number, b: number) => (bucket(r) << 10) | (bucket(g) << 5) | bucket(b);
const colourForKey = (key: number): Colour => ({ r: ((key >> 10) & 31) * bucketSize, g: ((key >> 5) & 31) * bucketSize, b: (key & 31) * bucketSize });

const compositedColour = (pixels: ShadedRaster, offset: number): Colour => {
  const alpha = (pixels.data[offset + 3] ?? 255) / 255;
  return {
    r: Math.round((pixels.data[offset] ?? 255) * alpha + 255 * (1 - alpha)),
    g: Math.round((pixels.data[offset + 1] ?? 255) * alpha + 255 * (1 - alpha)),
    b: Math.round((pixels.data[offset + 2] ?? 255) * alpha + 255 * (1 - alpha)),
  };
};

function dominantBackground(pixels: ShadedRaster): Colour {
  const histogram = new Map<number, number>();
  const perimeter = Math.max(3, Math.round(Math.min(pixels.width, pixels.height) * .012));
  for (let y = 0; y < pixels.height; y += 1) for (let x = 0; x < pixels.width; x += 1) {
    if (x >= perimeter && x < pixels.width - perimeter && y >= perimeter && y < pixels.height - perimeter) continue;
    const offset = (y * pixels.width + x) * 4;
    const colour = compositedColour(pixels, offset); const key = keyFor(colour.r, colour.g, colour.b);
    histogram.set(key, (histogram.get(key) ?? 0) + 1);
  }
  const key = [...histogram.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? 32767;
  return colourForKey(key);
}

function componentCandidates(pixels: ShadedRaster, background: Colour): Component[] {
  const total = pixels.width * pixels.height;
  const quantized = new Uint16Array(total);
  const histogram = new Map<number, number>();
  for (let index = 0; index < total; index += 1) {
    const offset = index * 4;
    const colour = compositedColour(pixels, offset); const key = keyFor(colour.r, colour.g, colour.b); quantized[index] = key;
    if (distance(colour, background) < 10) continue;
    histogram.set(key, (histogram.get(key) ?? 0) + 1);
  }
  // Text and decorative marks are much smaller than a writing card. Keeping
  // only colours with a modest page-wide population also avoids flooding BFS.
  const minimumColourPixels = Math.max(40, Math.round(total * .00012));
  const keys = [...histogram.entries()].filter(([key, count]) => count >= minimumColourPixels && distance(colourForKey(key), background) >= 10).map(([key]) => key);
  const visited = new Uint8Array(total);
  const components: Component[] = [];
  const allowed = new Set(keys);
  for (let start = 0; start < total; start += 1) {
      if (visited[start] || !allowed.has(quantized[start])) continue;
      const key = quantized[start]; const colour = colourForKey(key);
      const queue = [start]; visited[start] = 1;
      let pixelsInComponent = 0; let minX = pixels.width; let minY = pixels.height; let maxX = 0; let maxY = 0;
      while (queue.length) {
        const index = queue.pop()!; const x = index % pixels.width; const y = Math.floor(index / pixels.width);
        pixelsInComponent += 1; minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
        const neighbours = [index - 1, index + 1, index - pixels.width, index + pixels.width];
        for (const neighbour of neighbours) {
          if (neighbour < 0 || neighbour >= total || visited[neighbour]) continue;
          const nx = neighbour % pixels.width;
          if (Math.abs(nx - x) > 1) continue;
          const neighbourKey = quantized[neighbour];
          if (neighbourKey !== key) continue;
          visited[neighbour] = 1; queue.push(neighbour);
        }
      }
      components.push({ key, colour, pixels: pixelsInComponent, minX, minY, maxX, maxY });
  }
  return components;
}

function darkInkBounds(pixels: ShadedRaster, rect: ShadedRect, background: Colour): ShadedRect | undefined {
  const threshold = luminance(background) - 45;
  let minX = rect.x + rect.width; let minY = rect.y + rect.height; let maxX = rect.x; let maxY = rect.y; let count = 0;
  for (let y = rect.y; y < rect.y + rect.height; y += 1) for (let x = rect.x; x < rect.x + rect.width; x += 1) {
    const offset = (y * pixels.width + x) * 4;
    const colour = compositedColour(pixels, offset);
    if (luminance(colour) >= threshold) continue;
    count += 1; minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  return count ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : undefined;
}

function headingBands(pixels: ShadedRaster, rect: ShadedRect, fill: Colour): Array<{ y: number; height: number }> {
  const threshold = luminance(fill) - 45;
  const counts: number[] = [];
  for (let y = rect.y; y < rect.y + rect.height; y += 1) {
    let count = 0;
    for (let x = rect.x + 5; x < rect.x + rect.width - 5; x += 1) {
      if (luminance(compositedColour(pixels, (y * pixels.width + x) * 4)) < threshold) count += 1;
    }
    counts.push(count);
  }
  const minimumInk = Math.max(5, Math.round(rect.width * .012));
  const bands: Array<{ y: number; height: number }> = [];
  let start = -1;
  counts.forEach((count, index) => {
    if (count >= minimumInk && start < 0) start = index;
    if ((count < minimumInk || index === counts.length - 1) && start >= 0) {
      const end = count >= minimumInk && index === counts.length - 1 ? index : index - 1;
      if (end - start + 1 >= 2) bands.push({ y: rect.y + start, height: end - start + 1 });
      start = -1;
    }
  });
  return bands.filter((band) => band.y > rect.y + rect.height * .1 || band.height > rect.height * .03);
}

function hasDarkBorder(pixels: ShadedRaster, rect: ShadedRect, background: Colour): boolean {
  const threshold = luminance(background) - 55; let dark = 0; let edge = 0;
  const scan = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= pixels.width || y >= pixels.height) return;
    edge += 1; const offset = (y * pixels.width + x) * 4;
    if (luminance({ r: pixels.data[offset] ?? 255, g: pixels.data[offset + 1] ?? 255, b: pixels.data[offset + 2] ?? 255 }) < threshold) dark += 1;
  };
  for (let x = rect.x; x < rect.x + rect.width; x += 1) { scan(x, rect.y - 2); scan(x, rect.y - 1); scan(x, rect.y + rect.height); scan(x, rect.y + rect.height + 1); }
  for (let y = rect.y; y < rect.y + rect.height; y += 1) { scan(rect.x - 2, y); scan(rect.x - 1, y); scan(rect.x + rect.width, y); scan(rect.x + rect.width + 1, y); }
  return dark / Math.max(1, edge) > .2;
}

/** Return reviewable shaded writing regions in source pixel coordinates. */
export function suggestShadedRegions(pixels: ShadedRaster): ShadedRegionSuggestion[] {
  if (!pixels.width || !pixels.height || pixels.data.length < pixels.width * pixels.height * 3) return [];
  const background = dominantBackground(pixels);
  const minimumArea = Math.max(400, pixels.width * pixels.height * .002);
  const candidates = componentCandidates(pixels, background);
  const output: ShadedRegionSuggestion[] = [];
  for (const candidate of candidates) {
    const rect = { x: candidate.minX, y: candidate.minY, width: candidate.maxX - candidate.minX + 1, height: candidate.maxY - candidate.minY + 1 };
    const area = rect.width * rect.height;
    const fillRatio = candidate.pixels / Math.max(1, area);
    if (candidate.pixels < minimumArea || fillRatio < .72 || rect.width < pixels.width * .12 || rect.height < pixels.height * .025) continue;
    // A differently coloured tab can sit on top of a larger card (for
    // example, a summary label). It is an occupied decoration, not a second
    // writing region, so keep the containing component only.
    const containedByLarger = candidates.some((other) => {
      if (other === candidate) return false;
      const otherRect = { x: other.minX, y: other.minY, width: other.maxX - other.minX + 1, height: other.maxY - other.minY + 1 };
      const overlap = Math.max(0, Math.min(rect.x + rect.width, otherRect.x + otherRect.width) - Math.max(rect.x, otherRect.x))
        * Math.max(0, Math.min(rect.y + rect.height, otherRect.y + otherRect.height) - Math.max(rect.y, otherRect.y));
      return otherRect.width * otherRect.height > area * 2 && overlap / Math.max(1, area) > .45;
    });
    if (containedByLarger) continue;
    // A tall poster card may have small decorative marks crossing its outer
    // edge. Border rejection is useful for compact table headers, but would
    // discard a legitimate full-height sidebar in that case.
    if (rect.height < pixels.height * .3 && hasDarkBorder(pixels, rect, background)) continue;
    const occupied = darkInkBounds(pixels, rect, candidate.colour);
    let writingRect = { ...rect };
    const reasons = ["Large near-uniform shaded region"];
    const splitHeadings = rect.height > rect.width * 1.25 ? headingBands(pixels, rect, candidate.colour) : [];
    if (splitHeadings.length >= 2) {
      splitHeadings.forEach((heading, index) => {
        const next = splitHeadings[index + 1];
        const top = heading.y + heading.height + 12;
        const bottom = next ? next.y - 12 : rect.y + rect.height - 8;
        if (bottom - top < Math.max(28, rect.height * .06)) return;
        output.push({
          rect: { x: rect.x + 8, y: top, width: Math.max(20, rect.width - 16), height: bottom - top },
          occupied,
          fill: { r: candidate.colour.r, g: candidate.colour.g, b: candidate.colour.b },
          confidence: .62,
          selected: false,
          reasons: [...reasons, "Split below separated printed heading"],
        });
      });
      continue;
    }
    // A short printed label at the left of a card leaves a reliable free lane
    // to its right. Preserve the occupied bounds for callers that want to
    // render a review overlay over the original card.
    if (occupied && occupied.x - rect.x < rect.width * .35 && occupied.width < rect.width * .4 && occupied.y > rect.y + rect.height * .12 && occupied.y + occupied.height < rect.y + rect.height * .82) {
      const inset = Math.min(rect.x + rect.width - 20, occupied.x + occupied.width + 18);
      writingRect = { x: inset, y: rect.y + 8, width: Math.max(20, rect.x + rect.width - inset - 8), height: Math.max(20, rect.height - 16) };
      reasons.push("Reserved printed label area");
    }
    const confidence = clamp(.58 + Math.min(.1, fillRatio * .1), .55, .68);
    output.push({ rect: writingRect, occupied, fill: { r: candidate.colour.r, g: candidate.colour.g, b: candidate.colour.b }, confidence, selected: false, reasons });
  }
  return output.sort((left, right) => left.rect.y - right.rect.y || left.rect.x - right.rect.x);
}
