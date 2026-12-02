/**
 * Picks a readable default color for a field detected in a raster template.
 *
 * Rectangles passed to this module are in source-pixel coordinates (the same
 * space as RasterPixels), so callers with canonical template coordinates
 * should convert them before sampling. The sampler trims the field edge first
 * and then uses a local luminance mode. That keeps a printed border, rule, or
 * heading from changing the page polarity used for the field text.
 */

export type RasterPixels = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
};

export type SourceRect = { x: number; y: number; width: number; height: number };
export type RgbColor = readonly [number, number, number];

export const DARK_TEMPLATE_FIELD_TEXT = "#242424" as const;
export const LIGHT_TEMPLATE_FIELD_TEXT = "#f1f2f4" as const;
export type TemplateFieldTextColor = typeof DARK_TEMPLATE_FIELD_TEXT | typeof LIGHT_TEMPLATE_FIELD_TEXT;

export type BackgroundSample = {
  /** The estimated local background color, after alpha compositing over white. */
  rgb: RgbColor;
  /** WCAG relative luminance for rgb, in the inclusive [0, 1] range. */
  luminance: number;
  /** Number of source pixels sampled after the field-edge inset. */
  sampleCount: number;
};

export type TemplateFieldColorDecision = {
  color: TemplateFieldTextColor;
  background: BackgroundSample;
  darkContrast: number;
  lightContrast: number;
  contrast: number;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const finite = (value: number, fallback: number) => Number.isFinite(value) ? value : fallback;
const WHITE: RgbColor = [255, 255, 255];

/** Convert one sRGB channel in the 0–255 range to linear light. */
export function srgbChannelToLinear(channel: number) {
  const normalized = clamp(finite(channel, 0), 0, 255) / 255;
  return normalized <= .04045 ? normalized / 12.92 : ((normalized + .055) / 1.055) ** 2.4;
}

/** Calculate WCAG 2 relative luminance for an sRGB color. */
export function relativeLuminance(rgb: RgbColor) {
  return .2126 * srgbChannelToLinear(rgb[0])
    + .7152 * srgbChannelToLinear(rgb[1])
    + .0722 * srgbChannelToLinear(rgb[2]);
}

/** Calculate the WCAG contrast ratio between two sRGB colors. */
export function contrastRatio(first: RgbColor, second: RgbColor) {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + .05) / (darker + .05);
}

const rgbaAt = (pixels: RasterPixels, x: number, y: number): RgbColor => {
  const safeX = clamp(Math.floor(x), 0, Math.max(0, pixels.width - 1));
  const safeY = clamp(Math.floor(y), 0, Math.max(0, pixels.height - 1));
  const offset = (safeY * pixels.width + safeX) * 4;
  const alpha = clamp(finite(Number(pixels.data[offset + 3]), 255), 0, 255) / 255;
  // Transparent template pixels sit on notebook paper. Compositing over white
  // prevents an absent alpha channel from turning the default text white.
  return [
    finite(Number(pixels.data[offset]), 255) * alpha + 255 * (1 - alpha),
    finite(Number(pixels.data[offset + 1]), 255) * alpha + 255 * (1 - alpha),
    finite(Number(pixels.data[offset + 2]), 255) * alpha + 255 * (1 - alpha),
  ];
};

const median = (values: readonly number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

const normalizedRect = (rect: SourceRect, pixels: RasterPixels) => {
  const x1 = clamp(Math.min(finite(rect.x, 0), finite(rect.x + rect.width, 0)), 0, pixels.width);
  const y1 = clamp(Math.min(finite(rect.y, 0), finite(rect.y + rect.height, 0)), 0, pixels.height);
  const x2 = clamp(Math.max(finite(rect.x, 0), finite(rect.x + rect.width, 0)), 0, pixels.width);
  const y2 = clamp(Math.max(finite(rect.y, 0), finite(rect.y + rect.height, 0)), 0, pixels.height);
  return { x1, y1, x2, y2 };
};

/**
 * Estimate the field's local background from source pixels.
 *
 * The luminance histogram is smoothed over a small radius before its largest
 * mode is selected. A border or printed text is therefore treated as an
 * outlier when it occupies only part of the interior, including when the
 * foreground is antialiased. RGB medians within that mode preserve the local
 * hue without allowing a few printed pixels to skew it.
 */
export function sampleTemplateFieldBackground(pixels: RasterPixels, rect: SourceRect): BackgroundSample {
  const bounds = normalizedRect(rect, pixels);
  const width = Math.max(0, bounds.x2 - bounds.x1);
  const height = Math.max(0, bounds.y2 - bounds.y1);
  if (!width || !height || pixels.width <= 0 || pixels.height <= 0) return { rgb: WHITE, luminance: 1, sampleCount: 0 };

  const ratio = .08;
  const inset = Math.min(Math.min(width, height) * ratio, Math.min(width, height) / 2);
  const left = bounds.x1 + inset;
  const top = bounds.y1 + inset;
  const right = Math.max(left, bounds.x2 - inset);
  const bottom = Math.max(top, bounds.y2 - inset);
  const area = Math.max(1, (right - left) * (bottom - top));
  const maxSamples = 1600;
  const stride = Math.max(1, Math.ceil(Math.sqrt(area / maxSamples)));
  const samples: Array<{ rgb: RgbColor; luminance: number; bin: number }> = [];
  const firstX = Math.min(pixels.width - 1, Math.max(0, Math.floor(left)));
  const firstY = Math.min(pixels.height - 1, Math.max(0, Math.floor(top)));
  const lastX = Math.min(pixels.width - 1, Math.max(firstX, Math.ceil(right) - 1));
  const lastY = Math.min(pixels.height - 1, Math.max(firstY, Math.ceil(bottom) - 1));
  for (let y = firstY; y <= lastY; y += stride) {
    for (let x = firstX; x <= lastX; x += stride) {
      const rgb = rgbaAt(pixels, x, y);
      const luminance = relativeLuminance(rgb);
      samples.push({ rgb, luminance, bin: clamp(Math.round(luminance * 255), 0, 255) });
    }
  }
  if (!samples.length) {
    const rgb = rgbaAt(pixels, (bounds.x1 + bounds.x2) / 2, (bounds.y1 + bounds.y2) / 2);
    return { rgb, luminance: relativeLuminance(rgb), sampleCount: 1 };
  }

  const histogram = new Uint32Array(256);
  samples.forEach((sample) => { histogram[sample.bin] += 1; });
  const prefix = new Uint32Array(257);
  for (let index = 0; index < histogram.length; index += 1) prefix[index + 1] = prefix[index] + histogram[index];
  const radius = 12;
  const radiusBins = Math.max(1, Math.ceil(radius));
  let bestBin = samples[0].bin;
  let bestSupport = -1;
  for (let bin = 0; bin < histogram.length; bin += 1) {
    const lower = Math.max(0, bin - radiusBins);
    const upper = Math.min(255, bin + radiusBins);
    const support = prefix[upper + 1] - prefix[lower];
    // Equal support is uncommon, but choosing the denser exact bin makes a
    // flat page win over an antialiased fringe when both ranges are nearby.
    if (support > bestSupport || (support === bestSupport && histogram[bin] > histogram[bestBin])) {
      bestBin = bin;
      bestSupport = support;
    }
  }

  const selected = samples.filter((sample) => Math.abs(sample.bin - bestBin) <= radiusBins * 1.5);
  const candidates = selected.length ? selected : samples;
  const rgb: RgbColor = [
    median(candidates.map((sample) => sample.rgb[0])),
    median(candidates.map((sample) => sample.rgb[1])),
    median(candidates.map((sample) => sample.rgb[2])),
  ];
  return { rgb, luminance: relativeLuminance(rgb), sampleCount: samples.length };
}

const DARK_RGB: RgbColor = [36, 36, 36];
const LIGHT_RGB: RgbColor = [241, 242, 244];

/** Return the automatic color decision and its contrast evidence. */
export function evaluateTemplateFieldTextColor(pixels: RasterPixels, rect: SourceRect): TemplateFieldColorDecision {
  const background = sampleTemplateFieldBackground(pixels, rect);
  const darkContrast = contrastRatio(DARK_RGB, background.rgb);
  const lightContrast = contrastRatio(LIGHT_RGB, background.rgb);
  const color = darkContrast >= lightContrast ? DARK_TEMPLATE_FIELD_TEXT : LIGHT_TEMPLATE_FIELD_TEXT;
  return { color, background, darkContrast, lightContrast, contrast: Math.max(darkContrast, lightContrast) };
}

/**
 * Choose the default text color for one raster-template field.
 *
 * The darker ink is the normal light-paper default; the light ink is selected
 * only when it has the stronger measured WCAG contrast against the local
 * background.
 */
export function chooseTemplateFieldTextColor(pixels: RasterPixels, rect: SourceRect): TemplateFieldTextColor {
  return evaluateTemplateFieldTextColor(pixels, rect).color;
}
