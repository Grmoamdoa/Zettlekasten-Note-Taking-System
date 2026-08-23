export type BaselineMetricOptions = { fontFamily: string; fontSize: number; lineHeight: number; paddingTop: number; borderTop?: number };
/** Chrome between a text block's geometry edges and its rich editor. */
export const TEXT_BLOCK_CHROME = { borderTop: 1, borderBottom: 1, paddingTop: 4, paddingBottom: 4 } as const;

/** Height available to the nested rich editor inside a fixed text rectangle. */
export function textBlockEditorHeight(blockHeight: number) {
  return Math.max(0, blockHeight
    - TEXT_BLOCK_CHROME.borderTop
    - TEXT_BLOCK_CHROME.borderBottom
    - TEXT_BLOCK_CHROME.paddingTop
    - TEXT_BLOCK_CHROME.paddingBottom);
}

const metrics = new Map<string, number>();
const keyFor = (options: BaselineMetricOptions) => [options.fontFamily, options.fontSize, options.lineHeight, options.paddingTop, options.borderTop ?? 0].join("|");

/** Clears browser-derived metrics after a newly loaded font can change ascent. */
export function installBaselineMetricInvalidation() {
  if (typeof document === "undefined" || !("fonts" in document) || (document.fonts as FontFaceSet & { __latticeBaselineListener?: boolean }).__latticeBaselineListener) return;
  const fonts = document.fonts as FontFaceSet & { __latticeBaselineListener?: boolean };
  fonts.__latticeBaselineListener = true;
  fonts.addEventListener("loadingdone", () => metrics.clear());
}

/** The marker's top is the browser's actual inline baseline, including line-height leading. */
export function firstLineBaselineOffset(options: BaselineMetricOptions) {
  const key = keyFor(options);
  const cached = metrics.get(key);
  if (cached !== undefined) return cached;
  const fallback = (options.borderTop ?? 0) + options.paddingTop + options.fontSize * .8 + Math.max(0, options.lineHeight * options.fontSize - options.fontSize) / 2;
  if (typeof document === "undefined" || !document.body) return fallback;
  installBaselineMetricInvalidation();
  const probe = document.createElement("div");
  const marker = document.createElement("span");
  probe.style.cssText = `position:fixed;left:-10000px;top:-10000px;visibility:hidden;pointer-events:none;white-space:nowrap;font-family:${options.fontFamily};font-size:${options.fontSize}px;line-height:${options.lineHeight};padding-top:${options.paddingTop}px;border-top:${options.borderTop ?? 0}px solid transparent;`;
  marker.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline;";
  probe.textContent = "Hg";
  // Cloudflare's worker ambient types overload `append` with fetch-body types;
  // keep the browser operation explicit without weakening the runtime contract.
  (probe as unknown as { appendChild: (node: unknown) => unknown }).appendChild(marker);
  (document.body as unknown as { appendChild: (node: unknown) => unknown }).appendChild(probe);
  const offset = marker.getBoundingClientRect().top - probe.getBoundingClientRect().top;
  probe.remove();
  const measured = Number.isFinite(offset) && offset > 0 ? offset : fallback;
  metrics.set(key, measured);
  return measured;
}

/**
 * The canonical snap anchor for a rendered notebook field. This includes the
 * `.note-block` border/padding as well as the field's own editor padding.
 */
export function renderedFirstLineBaselineOffset(options: Omit<BaselineMetricOptions, "borderTop">) {
  return firstLineBaselineOffset({
    ...options,
    paddingTop: TEXT_BLOCK_CHROME.paddingTop + options.paddingTop,
    borderTop: TEXT_BLOCK_CHROME.borderTop,
  });
}
