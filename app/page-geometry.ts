import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH } from "./template-layout-model";
import type { Page } from "./workspace-model";

export type PageDimensions = { width: number; height: number };

export const canonicalPageDimensions: PageDimensions = {
  width: CANONICAL_PAGE_WIDTH,
  height: CANONICAL_PAGE_HEIGHT,
};

const validDimension = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** Native page width stays canonical so existing object/layout coordinates remain durable. */
export function pageDimensions(page: Pick<Page, "backgroundWidth" | "backgroundHeight">): PageDimensions {
  if (!validDimension(page.backgroundWidth) || !validDimension(page.backgroundHeight)) return canonicalPageDimensions;
  return { width: CANONICAL_PAGE_WIDTH, height: CANONICAL_PAGE_WIDTH * page.backgroundHeight / page.backgroundWidth };
}

export function pageContentScaleY(page: Pick<Page, "backgroundWidth" | "backgroundHeight">): number {
  return pageDimensions(page).height / CANONICAL_PAGE_HEIGHT;
}

export function pageDimensionMetadata(dimensions: PageDimensions | undefined): Pick<Page, "backgroundWidth" | "backgroundHeight"> {
  if (!dimensions || !validDimension(dimensions.width) || !validDimension(dimensions.height)) return {};
  return { backgroundWidth: dimensions.width, backgroundHeight: dimensions.height };
}
