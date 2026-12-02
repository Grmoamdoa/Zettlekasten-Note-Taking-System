import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_TOOLBAR_PREFERENCES,
  normalizeToolbarPreferences,
  readToolbarPreferences,
  setToolbarControlEnabled,
  TOOLBAR_PREFERENCES_STORAGE_KEY,
  writeToolbarPreferences,
  lineSpacingOptionsFor,
} from "../app/toolbar-settings";

describe("toolbar settings", () => {
  it("keeps Fit Lines available after a numeric override", () => {
    expect(lineSpacingOptionsFor(1.5, true).map((option) => option.value)).toEqual(["fit-lines", 1.5, 1.3, 1.55, 1.85, 2.15]);
  });

  it("preserves the existing full and shortened defaults", () => {
    const preferences = readToolbarPreferences({ getItem: () => null });

    expect(preferences).toEqual(DEFAULT_TOOLBAR_PREFERENCES);
    expect(preferences.full).toHaveLength(14);
    expect(preferences.shortened).toEqual([]);
    expect(preferences.full).not.toBe(DEFAULT_TOOLBAR_PREFERENCES.full);
  });

  it("filters unknown and duplicate controls while restoring registry order", () => {
    expect(normalizeToolbarPreferences({
      full: ["bold", "undo", "bold", "retired-control"],
      shortened: ["deepLink", "redo", "deepLink"],
    })).toEqual({
      full: ["undo", "bold"],
      shortened: ["redo", "deepLink"],
    });
  });

  it("keeps full and shortened selections independent", () => {
    const shortened = setToolbarControlEnabled(DEFAULT_TOOLBAR_PREFERENCES, "shortened", "bold", true);
    const withoutBoldInFull = setToolbarControlEnabled(shortened, "full", "bold", false);

    expect(withoutBoldInFull.shortened).toContain("bold");
    expect(withoutBoldInFull.full).not.toContain("bold");
    expect(DEFAULT_TOOLBAR_PREFERENCES.shortened).toEqual([]);
  });

  it("falls back from malformed storage and normalizes writes", () => {
    expect(readToolbarPreferences({ getItem: () => "{" })).toEqual(DEFAULT_TOOLBAR_PREFERENCES);

    const setItem = vi.fn();
    writeToolbarPreferences({ full: ["bold", "undo", "bold"], shortened: ["deepLink"] } as never, { setItem });
    expect(setItem).toHaveBeenCalledWith(TOOLBAR_PREFERENCES_STORAGE_KEY, JSON.stringify({
      version: 2,
      full: ["undo", "bold"],
      shortened: ["deepLink"],
    }));
  });

  it("adds text alignment once to pre-alignment saved full toolbars", () => {
    const legacy = JSON.stringify({ full: ["undo", "font", "bold"], shortened: ["bold"] });
    expect(readToolbarPreferences({ getItem: () => legacy })).toEqual({
      full: ["undo", "font", "textAlign", "bold"],
      shortened: ["bold"],
    });

    const current = JSON.stringify({ version: 2, full: ["undo", "bold"], shortened: [] });
    expect(readToolbarPreferences({ getItem: () => current })).toEqual({ full: ["undo", "bold"], shortened: [] });
  });

  it("survives denied storage access", () => {
    const deniedRead = { getItem: () => { throw new Error("denied"); } };
    const deniedWrite = { setItem: () => { throw new Error("denied"); } };

    expect(readToolbarPreferences(deniedRead)).toEqual(DEFAULT_TOOLBAR_PREFERENCES);
    expect(() => writeToolbarPreferences(DEFAULT_TOOLBAR_PREFERENCES, deniedWrite)).not.toThrow();
  });
});
