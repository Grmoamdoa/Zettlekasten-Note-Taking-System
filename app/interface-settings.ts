export const UI_SIZE_STORAGE_KEY = "lattice:ui-size";
export const COLOR_THEME_STORAGE_KEY = "lattice:color-theme";

export const UI_SIZE_OPTIONS = ["compact", "standard", "large"] as const;

export type UiSize = (typeof UI_SIZE_OPTIONS)[number];
export type ColorTheme = "light" | "dark";

export const DEFAULT_UI_SIZE: UiSize = "standard";
export const DEFAULT_COLOR_THEME: ColorTheme = "light";

export const isUiSize = (value: unknown): value is UiSize =>
  typeof value === "string" && UI_SIZE_OPTIONS.includes(value as UiSize);

export function readUiSize(storage?: Pick<Storage, "getItem"> | null): UiSize {
  try {
    const source = storage ?? (typeof window === "undefined" ? null : window.localStorage);
    const value = source?.getItem(UI_SIZE_STORAGE_KEY);
    return isUiSize(value) ? value : DEFAULT_UI_SIZE;
  } catch {
    return DEFAULT_UI_SIZE;
  }
}

export function writeUiSize(size: UiSize, storage?: Pick<Storage, "setItem"> | null): void {
  try {
    const target = storage ?? (typeof window === "undefined" ? null : window.localStorage);
    target?.setItem(UI_SIZE_STORAGE_KEY, size);
  } catch {
    // A storage denial must not prevent the setting from applying in memory.
  }
}

export function readColorTheme(storage?: Pick<Storage, "getItem"> | null): ColorTheme {
  try {
    const source = storage ?? (typeof window === "undefined" ? null : window.localStorage);
    return source?.getItem(COLOR_THEME_STORAGE_KEY) === "dark" ? "dark" : DEFAULT_COLOR_THEME;
  } catch {
    return DEFAULT_COLOR_THEME;
  }
}

export function writeColorTheme(theme: ColorTheme, storage?: Pick<Storage, "setItem"> | null): void {
  try {
    const target = storage ?? (typeof window === "undefined" ? null : window.localStorage);
    target?.setItem(COLOR_THEME_STORAGE_KEY, theme);
  } catch {
    // A storage denial must not prevent the setting from applying in memory.
  }
}
