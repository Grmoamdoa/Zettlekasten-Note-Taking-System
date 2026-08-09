import { pointInPolygon, Point } from "./geometry";
import { TEXT_BLOCK_CHROME } from "./baseline-metrics";
import { Page, stripHtml, TextBlock, Transform } from "./workspace-model";

export type TextWrapExclusion = {
  side: "left" | "right" | "below";
  width: number;
  top: number;
  height: number;
};

/** Keep image-adjacent text columns readable before falling below the image. */
export const MINIMUM_WRAP_COLUMN_WIDTH = 140;

export type TextPixelRect = { left: number; top: number; right: number; bottom: number };
export type TextSlice = { start: number; end: number };

/** A lasso selects text by enclosing the character's visual center, not by grazing its line box. */
export function lassoContainsTextCharacter(rect: TextPixelRect, polygon: Point[]) {
  return pointInPolygon({ x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 }, polygon);
}

/** Promote any touched character to its complete whitespace-delimited word. */
export function expandHitIndexesToWholeWords(text: string, hitIndexes: number[], structuralBoundaries: number[] = []) {
  const hits = new Set(hitIndexes);
  const expanded = new Set<number>();
  const boundaries = [...new Set([0, ...structuralBoundaries.filter((index) => index > 0 && index < text.length), text.length])].sort((a, b) => a - b);
  for (let boundaryIndex = 1; boundaryIndex < boundaries.length; boundaryIndex += 1) {
    const segmentStart = boundaries[boundaryIndex - 1];
    const segmentEnd = boundaries[boundaryIndex];
    for (const match of text.slice(segmentStart, segmentEnd).matchAll(/\S+/g)) {
      const start = segmentStart + (match.index ?? 0);
      const end = start + match[0].length;
      if (![...hits].some((index) => index >= start && index < end)) continue;
      for (let index = start; index < end; index += 1) expanded.add(index);
    }
  }
  return [...expanded].sort((a, b) => a - b);
}

/** Convert character hits into authored-text ranges, keeping spaces between hit words. */
export function contiguousHitTextSlices(text: string, hitIndexes: number[]): TextSlice[] {
  const hits = new Set(hitIndexes.filter((index) => index >= 0 && index < text.length));
  const sortedHits = [...hits].sort((a, b) => a - b);
  for (let index = 1; index < sortedHits.length; index += 1) {
    const previous = sortedHits[index - 1];
    const next = sortedHits[index];
    if (/^\s*$/.test(text.slice(previous + 1, next))) {
      for (let gap = previous + 1; gap < next; gap += 1) hits.add(gap);
    }
  }

  const ranges: TextSlice[] = [];
  let start: number | null = null;
  for (let index = 0; index <= text.length; index += 1) {
    if (index < text.length && hits.has(index)) {
      start ??= index;
      continue;
    }
    if (start === null) continue;
    let trimmedStart = start;
    let trimmedEnd = index;
    while (trimmedStart < trimmedEnd && /\s/.test(text[trimmedStart])) trimmedStart += 1;
    while (trimmedEnd > trimmedStart && /\s/.test(text[trimmedEnd - 1])) trimmedEnd -= 1;
    if (trimmedStart < trimmedEnd) ranges.push({ start: trimmedStart, end: trimmedEnd });
    start = null;
  }
  return ranges;
}

/** Keep only exclusions that touch rendered ink rather than merely the text box. */
export function filterWrapExclusionsByTextPixels(exclusions: TextWrapExclusion[], pixels: TextPixelRect[], editorWidth: number) {
  if (!pixels.length) return [];
  return exclusions.filter((item) => {
    const left = item.side === "left" ? 0 : item.side === "right" ? editorWidth - item.width : 0;
    const right = item.side === "left" ? item.width : item.side === "right" ? editorWidth : editorWidth;
    const top = item.top;
    const bottom = item.top + item.height;
    return pixels.some((pixel) => pixel.right > left && pixel.left < right && pixel.bottom > top && pixel.top < bottom);
  });
}

export function axisAlignedBounds(transform: Transform): Transform {
  const radians = (transform.rotation * Math.PI) / 180;
  const rotatedWidth = Math.abs(transform.width * Math.cos(radians)) + Math.abs(transform.height * Math.sin(radians));
  const rotatedHeight = Math.abs(transform.width * Math.sin(radians)) + Math.abs(transform.height * Math.cos(radians));
  return {
    x: transform.x + (transform.width - rotatedWidth) / 2,
    y: transform.y + (transform.height - rotatedHeight) / 2,
    width: rotatedWidth,
    height: rotatedHeight,
    rotation: 0,
  };
}

/** Rectangle-based exclusions in page coordinates; rotation uses its honest AABB. */
export function rectangularTextWrapExclusions(page: Page, block: TextBlock): TextWrapExclusion[] {
  const gap = 8;
  if (!stripHtml(block.html)) return [];
  const blockPadding = {
    top: block.padding?.top ?? 8,
    right: block.padding?.right ?? 10,
    bottom: block.padding?.bottom ?? 8,
    left: block.padding?.left ?? 10,
  };
  const blockChrome = TEXT_BLOCK_CHROME.borderTop + TEXT_BLOCK_CHROME.paddingTop;
  const textBounds = {
    left: block.x + blockChrome + blockPadding.left,
    top: block.y + blockChrome + blockPadding.top,
    right: block.x + block.width - blockChrome - blockPadding.right,
    bottom: block.y + block.height - blockChrome - blockPadding.bottom,
  };
  const contentWidth = textBounds.right - textBounds.left;
  const obstacles: Transform[] = page.attachments
    .filter((attachment) => attachment.mime.toLowerCase().startsWith("image/"));

  return obstacles.flatMap((obstacle): TextWrapExclusion[] => {
    const visualObstacle = axisAlignedBounds(obstacle);
    const obstacleLeft = visualObstacle.x - gap;
    const obstacleRight = visualObstacle.x + visualObstacle.width + gap;
    const obstacleTop = visualObstacle.y - gap;
    const obstacleBottom = visualObstacle.y + visualObstacle.height + gap;
    const top = Math.max(textBounds.top, obstacleTop);
    // Keep the obstacle's real lower edge. Clipping it to the current block
    // height makes the generated float grow with the block it is measuring.
    if (obstacleRight <= textBounds.left || obstacleLeft >= textBounds.right || obstacleTop >= textBounds.bottom || obstacleBottom <= top) return [];
    const candidates = [
      {
        side: "left" as const,
        width: Math.max(0, Math.min(contentWidth, obstacleRight - textBounds.left)),
      },
      {
        side: "right" as const,
        width: Math.max(0, Math.min(contentWidth, textBounds.right - obstacleLeft)),
      },
    ].map((candidate) => ({ ...candidate, remaining: contentWidth - candidate.width }))
      .filter((candidate) => candidate.width > 0 && candidate.remaining >= MINIMUM_WRAP_COLUMN_WIDTH)
      .sort((first, second) => second.remaining - first.remaining);
    const side = candidates[0];
    if (!side) {
      return [{
        side: "below",
        width: contentWidth,
        top: top - textBounds.top,
        height: obstacleBottom - top,
      }];
    }
    return [{
      side: side.side,
      width: side.width,
      top: top - textBounds.top,
      height: obstacleBottom - top,
    }];
  }).filter((item) => item.width > 0);
}
