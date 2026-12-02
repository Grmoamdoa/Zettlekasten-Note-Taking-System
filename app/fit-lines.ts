import { measuredLineMetrics, TEXT_BLOCK_CHROME } from "./baseline-metrics";

export type FitLinesMetadata = { firstBaseline: number; pitch: number; lineCount?: number };

export type FitLinesRenderMetrics = {
  /** CSS line-height ratio after the page's vertical aspect transform. */
  lineHeight: number;
  /** Fixed CSS line box distance; keeps inline formatting from changing the measured pitch. */
  lineHeightPx: number;
  /** Correct browser line-box quantization, including Safari's integer advance. */
  editorScaleY: number;
  /** Editor padding before the browser-advance and page-scale transforms. */
  paddingTop: number;
  /** Local translation when the target baseline is above the natural first baseline. */
  translateY: number;
  /** Minimum local block height needed for the measured final line at this font size. */
  requiredHeight: number;
  /** Baseline marker offset in the block's local canonical coordinates. */
  baselineOffset: number;
};

/**
 * Derive render-time styles for a fitted ruled block. Notebook page content is
 * stretched vertically for imported aspect ratios, while the nested editor is
 * inverse-scaled to keep glyphs readable. Feeding the page scale into the CSS
 * line box preserves the printed pitch without stretching the glyphs.
 */
export function fitLinesRenderMetrics(input: {
  fitLines: FitLinesMetadata;
  fontFamily: string;
  fontSize: number;
  pageScaleY: number;
}): FitLinesRenderMetrics {
  const pageScaleY = Number.isFinite(input.pageScaleY) && input.pageScaleY > 0 ? input.pageScaleY : 1;
  const fontSize = Math.max(1, input.fontSize);
  const lineHeightPx = input.fitLines.pitch * pageScaleY;
  const lineHeight = lineHeightPx / fontSize;
  const baselineOffset = input.fitLines.firstBaseline;
  const outerChrome = (TEXT_BLOCK_CHROME.borderTop + TEXT_BLOCK_CHROME.paddingTop) * pageScaleY;
  const measured = measuredLineMetrics(input.fontFamily, fontSize, lineHeightPx);
  const editorScaleY = lineHeightPx / measured.advance;
  const desiredPaddingTop = (baselineOffset * pageScaleY - outerChrome) / editorScaleY - measured.baseline;
  const paddingTop = Math.max(0, desiredPaddingTop);
  const translateY = Math.min(0, desiredPaddingTop);
  const lineCount = Number.isInteger(input.fitLines.lineCount) && (input.fitLines.lineCount ?? 0) >= 2 ? input.fitLines.lineCount! : 1;
  const finalBaseline = baselineOffset + input.fitLines.pitch * (lineCount - 1);
  const finalDescenderAllowance = Math.max(fontSize * .45, 4) * Math.max(1, editorScaleY);
  const requiredHeight = finalBaseline + finalDescenderAllowance / pageScaleY + TEXT_BLOCK_CHROME.paddingBottom + TEXT_BLOCK_CHROME.borderBottom;
  return { lineHeight, lineHeightPx, editorScaleY, paddingTop, translateY, baselineOffset, requiredHeight };
}
