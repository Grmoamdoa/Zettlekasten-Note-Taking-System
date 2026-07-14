import { Page, TextBlock, Transform } from "./workspace-model";

export type TextWrapExclusion = {
  side: "left" | "right";
  width: number;
  top: number;
  height: number;
};

export type TextPixelRect = { left: number; top: number; right: number; bottom: number };

/** Keep only exclusions that touch rendered ink rather than merely the text box. */
export function filterWrapExclusionsByTextPixels(exclusions: TextWrapExclusion[], pixels: TextPixelRect[], editorWidth: number) {
  if (!pixels.length) return [];
  return exclusions.filter((item) => {
    const left = item.side === "left" ? 0 : editorWidth - item.width;
    const right = item.side === "left" ? item.width : editorWidth;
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
  const textBounds = { left: block.x + 10, top: block.y + 8, right: block.x + block.width - 10, bottom: block.y + block.height - 8 };
  const obstacles: Transform[] = [
    ...page.blocks.filter((item) => item.id !== block.id),
    ...page.attachments,
    ...page.regions,
  ].map(axisAlignedBounds);

  return obstacles.flatMap((obstacle): TextWrapExclusion[] => {
    const left = Math.max(textBounds.left, obstacle.x - gap);
    const right = Math.min(textBounds.right, obstacle.x + obstacle.width + gap);
    const top = Math.max(textBounds.top, obstacle.y - gap);
    const bottom = Math.min(textBounds.bottom, obstacle.y + obstacle.height + gap);
    if (right <= left || bottom <= top) return [];
    const side = (left + right) / 2 <= (textBounds.left + textBounds.right) / 2 ? "left" : "right";
    const rawWidth = side === "left" ? right - textBounds.left : textBounds.right - left;
    return [{
      side,
      width: Math.max(0, Math.min(rawWidth, block.width - 100)),
      top: top - block.y,
      height: bottom - top,
    }];
  }).filter((item) => item.width > 0);
}
