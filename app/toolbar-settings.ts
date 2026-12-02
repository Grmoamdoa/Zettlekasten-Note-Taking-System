export const TOOLBAR_PREFERENCES_STORAGE_KEY = "lattice:toolbar-preferences";
const TOOLBAR_PREFERENCES_VERSION = 2;

export const TOOLBAR_CONTROLS = [
  { id: "undo", label: "Undo", description: "Undo the most recent workspace change." },
  { id: "redo", label: "Redo", description: "Restore the most recently undone change." },
  { id: "font", label: "Font", description: "Choose the typeface for the selected writing field." },
  { id: "fontSize", label: "Font size", description: "Set the text size for the selected writing field." },
  { id: "textAlign", label: "Text alignment", description: "Align the selected writing field left, center, or right." },
  { id: "bold", label: "Bold", description: "Toggle bold formatting for selected text." },
  { id: "italic", label: "Italic", description: "Toggle italic formatting for selected text." },
  { id: "underline", label: "Underline", description: "Toggle underline formatting for selected text." },
  { id: "bulletedList", label: "Bulleted list", description: "Turn selected text into a bulleted list." },
  { id: "numberedList", label: "Numbered list", description: "Turn selected text into a numbered list." },
  { id: "highlight", label: "Highlight", description: "Highlight selected text." },
  { id: "textColor", label: "Text color", description: "Choose a color for selected text." },
  { id: "lineSpacing", label: "Line spacing", description: "Adjust spacing between lines of text." },
  { id: "deepLink", label: "Create deep link", description: "Link selected text or the selected object." },
] as const;

export type ToolbarControlId = (typeof TOOLBAR_CONTROLS)[number]["id"];
export type ToolbarState = "full" | "shortened";
export type ToolbarPreferences = Record<ToolbarState, ToolbarControlId[]>;
export type ToolbarControlGroup = "history" | "formatting" | "details";

export const TOOLBAR_CONTROL_GROUP: Record<ToolbarControlId, ToolbarControlGroup> = {
  undo: "history",
  redo: "history",
  font: "formatting",
  fontSize: "formatting",
  textAlign: "formatting",
  bold: "formatting",
  italic: "formatting",
  underline: "formatting",
  bulletedList: "formatting",
  numberedList: "formatting",
  highlight: "formatting",
  textColor: "formatting",
  lineSpacing: "details",
  deepLink: "details",
};

export const LINE_SPACING_PRESETS = [
  { label: "Tight", value: 1.3 },
  { label: "Normal", value: 1.55 },
  { label: "Relaxed", value: 1.85 },
  { label: "Airy", value: 2.15 },
] as const;

export type LineSpacingValue = number | "fit-lines";

export const lineSpacingOptionsFor = (currentValue: number, fitLines = false): Array<{ label: string; value: LineSpacingValue }> => [
  ...(fitLines ? [{ label: "Fit Lines", value: "fit-lines" as const }] : []),
  ...(LINE_SPACING_PRESETS.some((preset) => preset.value === currentValue) ? [] : [{ label: `Custom · ${currentValue}`, value: currentValue }]),
  ...LINE_SPACING_PRESETS,
];

const TOOLBAR_CONTROL_IDS = new Set<string>(TOOLBAR_CONTROLS.map((control) => control.id));
const ALL_TOOLBAR_CONTROL_IDS = TOOLBAR_CONTROLS.map((control) => control.id);

export const DEFAULT_TOOLBAR_PREFERENCES: ToolbarPreferences = {
  full: [...ALL_TOOLBAR_CONTROL_IDS],
  shortened: [],
};

const normalizeControlIds = (value: unknown, fallback: ToolbarControlId[]): ToolbarControlId[] => {
  if (!Array.isArray(value)) return [...fallback];
  const selected = new Set(value.filter((id): id is ToolbarControlId => typeof id === "string" && TOOLBAR_CONTROL_IDS.has(id)));
  return ALL_TOOLBAR_CONTROL_IDS.filter((id) => selected.has(id));
};

export function normalizeToolbarPreferences(value: unknown): ToolbarPreferences {
  if (!value || typeof value !== "object") return {
    full: [...DEFAULT_TOOLBAR_PREFERENCES.full],
    shortened: [...DEFAULT_TOOLBAR_PREFERENCES.shortened],
  };
  const candidate = value as Partial<ToolbarPreferences>;
  return {
    full: normalizeControlIds(candidate.full, DEFAULT_TOOLBAR_PREFERENCES.full),
    shortened: normalizeControlIds(candidate.shortened, DEFAULT_TOOLBAR_PREFERENCES.shortened),
  };
}

export function readToolbarPreferences(storage?: Pick<Storage, "getItem"> | null): ToolbarPreferences {
  try {
    const source = storage ?? (typeof window === "undefined" ? null : window.localStorage);
    const saved = source?.getItem(TOOLBAR_PREFERENCES_STORAGE_KEY);
    if (!saved) return normalizeToolbarPreferences(null);
    const parsed = JSON.parse(saved) as Partial<ToolbarPreferences> & { version?: number };
    const normalized = normalizeToolbarPreferences(parsed);
    if ((parsed.version ?? 1) < TOOLBAR_PREFERENCES_VERSION && !normalized.full.includes("textAlign")) {
      normalized.full = ALL_TOOLBAR_CONTROL_IDS.filter((id) => id === "textAlign" || normalized.full.includes(id));
    }
    return normalized;
  } catch {
    return normalizeToolbarPreferences(null);
  }
}

export function writeToolbarPreferences(preferences: ToolbarPreferences, storage?: Pick<Storage, "setItem"> | null): void {
  try {
    const target = storage ?? (typeof window === "undefined" ? null : window.localStorage);
    target?.setItem(TOOLBAR_PREFERENCES_STORAGE_KEY, JSON.stringify({ version: TOOLBAR_PREFERENCES_VERSION, ...normalizeToolbarPreferences(preferences) }));
  } catch {
    // A storage denial must not prevent the setting from applying in memory.
  }
}

export function setToolbarControlEnabled(
  preferences: ToolbarPreferences,
  state: ToolbarState,
  controlId: ToolbarControlId,
  enabled: boolean,
): ToolbarPreferences {
  const selected = new Set(preferences[state]);
  if (enabled) selected.add(controlId);
  else selected.delete(controlId);
  return {
    ...preferences,
    [state]: ALL_TOOLBAR_CONTROL_IDS.filter((id) => selected.has(id)),
  };
}
