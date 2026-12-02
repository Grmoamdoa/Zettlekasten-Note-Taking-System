"use client";

import {
  ALargeSmall, AlignCenter, AlignLeft, AlignRight, AlignVerticalSpaceAround, Bold, Check, GripVertical, Highlighter, Italic, Link2, List,
  ListOrdered, type LucideIcon, Minimize2, Monitor, Palette, Redo2, SlidersHorizontal, Type, Underline, Undo2, X,
} from "lucide-react";
import { KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from "react";
import type { ColorTheme, UiSize } from "./interface-settings";
import {
  lineSpacingOptionsFor, setToolbarControlEnabled, TOOLBAR_CONTROL_GROUP, TOOLBAR_CONTROLS,
  type ToolbarControlId, type ToolbarPreferences, type ToolbarState,
} from "./toolbar-settings";

type SettingsCategoryId = "interface" | "toolbar";

type SettingsCategory = {
  id: SettingsCategoryId;
  label: string;
  description: string;
  available: boolean;
  icon: typeof Monitor;
};

const SETTINGS_CATEGORIES: SettingsCategory[] = [
  { id: "interface", label: "Interface", description: "Application controls and display", available: true, icon: Monitor },
  { id: "toolbar", label: "Toolbar", description: "Visible controls in each toolbar state", available: true, icon: SlidersHorizontal },
];

const UI_SIZE_CARDS: Array<{ id: UiSize; label: string }> = [
  { id: "compact", label: "Compact" },
  { id: "standard", label: "Standard" },
  { id: "large", label: "Large" },
];

type ToolbarSettingsGroup = {
  id: string;
  label: string;
  controls: ToolbarControlId[];
};

const TOOLBAR_SETTINGS_GROUPS: ToolbarSettingsGroup[] = [
  { id: "history", label: "History", controls: ["undo", "redo"] },
  { id: "text", label: "Text", controls: ["font", "fontSize", "textAlign", "bold", "italic", "underline"] },
  { id: "lists-color", label: "Lists & color", controls: ["bulletedList", "numberedList", "highlight", "textColor", "lineSpacing"] },
  { id: "links", label: "Links", controls: ["deepLink"] },
];

const TOOLBAR_SETTINGS_ICONS: Record<ToolbarControlId, LucideIcon> = {
  undo: Undo2,
  redo: Redo2,
  font: Type,
  fontSize: ALargeSmall,
  textAlign: AlignLeft,
  bold: Bold,
  italic: Italic,
  underline: Underline,
  bulletedList: List,
  numberedList: ListOrdered,
  highlight: Highlighter,
  textColor: Palette,
  lineSpacing: AlignVerticalSpaceAround,
  deepLink: Link2,
};

const TOOLBAR_SETTINGS_CONTROL_BY_ID = new Map(TOOLBAR_CONTROLS.map((control) => [control.id, control]));
const focusableSelector = "button:not([disabled]):not([tabindex='-1']), input:not([disabled]):not([tabindex='-1']), select:not([disabled]):not([tabindex='-1']), textarea:not([disabled]):not([tabindex='-1']), a[href], [tabindex]:not([tabindex='-1'])";

type ToolbarPreviewState = {
  font: string;
  fontSize: string;
  lineSpacing: number;
  lineSpacingMode?: "fit-lines";
  hasFitLines?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  hasTextBlock: boolean;
  activeEditorMatchesSelection: boolean;
  formats: {
    bold: boolean;
    italic: boolean;
    underline: boolean;
    unorderedList: boolean;
    orderedList: boolean;
    highlight: boolean;
    textAlign: "left" | "center" | "right";
  };
};

type ApplicationSettingsDialogProps = {
  uiSize: UiSize;
  onUiSizeChange: (size: UiSize) => void;
  colorTheme: ColorTheme;
  onColorThemeChange: (theme: ColorTheme) => void;
  toolbarPreferences: ToolbarPreferences;
  onToolbarPreferencesChange: (preferences: ToolbarPreferences) => void;
  toolbarPreviewState: ToolbarPreviewState;
  onClose: () => void;
};

export function ApplicationSettingsDialog({ uiSize, onUiSizeChange, colorTheme, onColorThemeChange, toolbarPreferences, onToolbarPreferencesChange, toolbarPreviewState, onClose }: ApplicationSettingsDialogProps) {
  const dialogRef = useRef<HTMLElement>(null);
  const standardCardRef = useRef<HTMLButtonElement>(null);
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>("interface");
  const [activeToolbarState, setActiveToolbarState] = useState<ToolbarState>("full");

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const selectedCard = dialogRef.current?.querySelector<HTMLButtonElement>(`[data-ui-size-option="${uiSize}"]`);
      (selectedCard ?? standardCardRef.current)?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [uiSize]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const containFocus = (event: FocusEvent) => {
      if (dialog.contains(event.target as Node)) return;
      window.requestAnimationFrame(() => {
        const selectedCard = dialog.querySelector<HTMLButtonElement>(`[data-ui-size-option="${uiSize}"]`);
        const selectedCategory = dialog.querySelector<HTMLButtonElement>(`#settings-category-${activeCategory}`);
        (selectedCard ?? selectedCategory ?? standardCardRef.current)?.focus();
      });
    };
    document.addEventListener("focusin", containFocus);
    return () => document.removeEventListener("focusin", containFocus);
  }, [activeCategory, uiSize]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...dialogRef.current?.querySelectorAll<HTMLElement>(focusableSelector) ?? []];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const activeCategoryDetails = SETTINGS_CATEGORIES.find((category) => category.id === activeCategory)!;
  const selectCategoryWithKeyboard = (event: ReactKeyboardEvent<HTMLButtonElement>, current: SettingsCategoryId) => {
    const currentIndex = SETTINGS_CATEGORIES.findIndex((category) => category.id === current);
    const nextIndex = event.key === "ArrowDown"
      ? (currentIndex + 1) % SETTINGS_CATEGORIES.length
      : event.key === "ArrowUp"
        ? (currentIndex - 1 + SETTINGS_CATEGORIES.length) % SETTINGS_CATEGORIES.length
        : event.key === "Home" ? 0 : event.key === "End" ? SETTINGS_CATEGORIES.length - 1 : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = SETTINGS_CATEGORIES[nextIndex].id;
    setActiveCategory(next);
    window.requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLButtonElement>(`#settings-category-${next}`)?.focus());
  };
  const selectToolbarStateWithKeyboard = (event: ReactKeyboardEvent<HTMLButtonElement>, current: ToolbarState) => {
    const next = event.key === "ArrowLeft" || event.key === "ArrowRight"
      ? current === "full" ? "shortened" : "full"
      : event.key === "Home" ? "full" : event.key === "End" ? "shortened" : null;
    if (!next) return;
    event.preventDefault();
    setActiveToolbarState(next);
    window.requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLButtonElement>(`#toolbar-state-${next}`)?.focus());
  };
  const selectSizeWithKeyboard = (event: ReactKeyboardEvent<HTMLButtonElement>, current: UiSize) => {
    const currentIndex = UI_SIZE_CARDS.findIndex((card) => card.id === current);
    const nextIndex = event.key === "ArrowRight" || event.key === "ArrowDown"
      ? (currentIndex + 1) % UI_SIZE_CARDS.length
      : event.key === "ArrowLeft" || event.key === "ArrowUp"
        ? (currentIndex - 1 + UI_SIZE_CARDS.length) % UI_SIZE_CARDS.length
        : event.key === "Home" ? 0 : event.key === "End" ? UI_SIZE_CARDS.length - 1 : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = UI_SIZE_CARDS[nextIndex].id;
    onUiSizeChange(next);
    window.requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLButtonElement>(`[data-ui-size-option="${next}"]`)?.focus());
  };
  const renderToolbarPreviewControl = (controlId: ToolbarControlId) => {
    switch (controlId) {
      case "undo":
        return <button type="button" tabIndex={-1} className="command-icon" disabled={!toolbarPreviewState.canUndo}><Undo2 size={17} /></button>;
      case "redo":
        return <button type="button" tabIndex={-1} className="command-icon" disabled={!toolbarPreviewState.canRedo}><Redo2 size={17} /></button>;
      case "font":
        return <select tabIndex={-1} aria-label="Preview font" value={toolbarPreviewState.font} disabled={!toolbarPreviewState.hasTextBlock} onChange={() => undefined}><option>Inter</option><option>Source Serif 4</option><option>Georgia</option><option>Monospace</option></select>;
      case "fontSize":
        return <label className="font-size-control"><span>Size</span><input tabIndex={-1} aria-label="Preview font size" type="number" min="8" max="96" value={toolbarPreviewState.fontSize} disabled={!toolbarPreviewState.hasTextBlock} readOnly /></label>;
      case "textAlign":
        return <span className="text-align-control" role="group" aria-label="Preview text alignment"><button type="button" tabIndex={-1} className="format-button" aria-label="Preview align left" aria-pressed={toolbarPreviewState.formats.textAlign === "left"} disabled={!toolbarPreviewState.hasTextBlock}><AlignLeft size={15} /></button><button type="button" tabIndex={-1} className="format-button" aria-label="Preview align center" aria-pressed={toolbarPreviewState.formats.textAlign === "center"} disabled={!toolbarPreviewState.hasTextBlock}><AlignCenter size={15} /></button><button type="button" tabIndex={-1} className="format-button" aria-label="Preview align right" aria-pressed={toolbarPreviewState.formats.textAlign === "right"} disabled={!toolbarPreviewState.hasTextBlock}><AlignRight size={15} /></button></span>;
      case "bold":
        return <button type="button" tabIndex={-1} className="format-button" aria-pressed={toolbarPreviewState.formats.bold} disabled={!toolbarPreviewState.activeEditorMatchesSelection}><strong>B</strong></button>;
      case "italic":
        return <button type="button" tabIndex={-1} className="format-button italic" aria-pressed={toolbarPreviewState.formats.italic} disabled={!toolbarPreviewState.activeEditorMatchesSelection}>I</button>;
      case "underline":
        return <button type="button" tabIndex={-1} className="format-button underline" aria-pressed={toolbarPreviewState.formats.underline} disabled={!toolbarPreviewState.activeEditorMatchesSelection}>U</button>;
      case "bulletedList":
        return <button type="button" tabIndex={-1} className="format-button" aria-pressed={toolbarPreviewState.formats.unorderedList} disabled={!toolbarPreviewState.activeEditorMatchesSelection}><List size={16} /></button>;
      case "numberedList":
        return <button type="button" tabIndex={-1} className="format-button" aria-pressed={toolbarPreviewState.formats.orderedList} disabled={!toolbarPreviewState.activeEditorMatchesSelection}><ListOrdered size={16} /></button>;
      case "highlight":
        return <button type="button" tabIndex={-1} className="format-button" aria-pressed={toolbarPreviewState.formats.highlight} disabled={!toolbarPreviewState.activeEditorMatchesSelection}><Highlighter size={16} /></button>;
      case "textColor":
        return <label className="color-control" aria-label="Preview text color"><input tabIndex={-1} type="color" defaultValue="#354153" disabled={!toolbarPreviewState.activeEditorMatchesSelection} /></label>;
      case "lineSpacing":
        return <select tabIndex={-1} aria-label="Preview line spacing" value={toolbarPreviewState.lineSpacingMode === "fit-lines" ? "fit-lines" : toolbarPreviewState.lineSpacing} disabled={!toolbarPreviewState.hasTextBlock} onChange={() => undefined}>{lineSpacingOptionsFor(toolbarPreviewState.lineSpacing, toolbarPreviewState.hasFitLines === true).map((preset) => <option key={preset.value} value={preset.value}>{preset.label}</option>)}</select>;
      case "deepLink":
        return <button type="button" tabIndex={-1} className="command-icon"><Link2 size={17} /></button>;
    }
  };

  return (
    <div
      className="modal-backdrop application-settings-backdrop"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        ref={dialogRef}
        id="application-settings-dialog"
        className="application-settings-modal ui-chrome"
        role="dialog"
        aria-modal="true"
        aria-labelledby="application-settings-title"
        aria-describedby="application-settings-description"
        onKeyDown={handleKeyDown}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="application-settings-header">
          <h2 id="application-settings-title">Settings</h2>
          <button type="button" className="modal-close" aria-label="Close application settings" onClick={onClose}><X size={17} /></button>
        </header>

        <div className="application-settings-body">
          <nav className="application-settings-nav" aria-label="Settings categories">
            <div className="application-settings-category-list" role="tablist" aria-orientation="vertical">
              {SETTINGS_CATEGORIES.map((category) => {
                const Icon = category.icon;
                const selected = activeCategory === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    id={`settings-category-${category.id}`}
                    aria-controls={category.available ? `settings-panel-${category.id}` : undefined}
                    aria-disabled={!category.available}
                    disabled={!category.available}
                    tabIndex={selected ? 0 : -1}
                    className={`application-settings-category ${selected ? "active" : ""}`}
                    onClick={() => category.available && setActiveCategory(category.id)}
                    onKeyDown={(event) => selectCategoryWithKeyboard(event, category.id)}
                    title={category.available ? category.description : `${category.label} settings coming soon`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{category.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="application-settings-content">
            <section id={`settings-panel-${activeCategoryDetails.id}`} role="tabpanel" aria-labelledby={`settings-category-${activeCategoryDetails.id}`}>
              <div className="application-settings-title-block">
                <h3>{activeCategoryDetails.label}</h3>
              </div>

              {activeCategory === "interface" ? <>
                <fieldset className="application-settings-group">
                  <legend>UI size</legend>
                  <div className="application-settings-size-options" role="radiogroup" aria-label="UI size">
                    {UI_SIZE_CARDS.map((card) => {
                      const selected = uiSize === card.id;
                      return (
                        <button
                          key={card.id}
                          ref={card.id === "standard" ? standardCardRef : undefined}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          tabIndex={selected ? 0 : -1}
                          data-ui-size-option={card.id}
                          className={`application-settings-size-card ${selected ? "active" : ""}`}
                          onClick={() => onUiSizeChange(card.id)}
                          onKeyDown={(event) => selectSizeWithKeyboard(event, card.id)}
                        >
                          <span className="application-settings-size-card-header"><strong>{card.label}</strong>{selected && <span className="application-settings-check" aria-label="Selected"><Check size={12} aria-hidden="true" /></span>}</span>
                          <span className={`application-settings-size-preview is-${card.id}`} aria-hidden="true">
                            <span className="application-settings-size-preview-rail"><i /><i /><i /><i /></span>
                            <span className="application-settings-size-preview-rows">
                              <span className="application-settings-size-preview-row"><i /><b /></span>
                              <span className="application-settings-size-preview-row"><i /><b /></span>
                              <span className="application-settings-size-preview-row"><i /><b /></span>
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p id="application-settings-description" className="application-settings-note">Adjust the size of application controls, icons, and interface text.</p>
                </fieldset>
                <fieldset className="application-settings-group application-settings-appearance-group">
                  <legend>Appearance</legend>
                  <label className="application-settings-toggle-row">
                    <span><strong>Dark mode</strong><small>Use a darker palette for application controls and workspace surfaces.</small></span>
                    <input type="checkbox" role="switch" aria-label="Dark mode" checked={colorTheme === "dark"} onChange={(event) => onColorThemeChange(event.target.checked ? "dark" : "light")} />
                  </label>
                </fieldset>
              </> : <>
                <p id="application-settings-description" className="application-settings-toolbar-intro">Choose which controls appear in the formatting toolbar. Changes apply instantly in the preview.</p>
                <div className="application-settings-toolbar-state-tabs" role="tablist" aria-label="Toolbar states">
                  {(["full", "shortened"] as ToolbarState[]).map((state) => {
                    const selected = activeToolbarState === state;
                    const label = state === "full" ? "Full toolbar" : "Shortened toolbar";
                    return <button
                      key={state}
                      id={`toolbar-state-${state}`}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-controls={`toolbar-controls-${state}`}
                      tabIndex={selected ? 0 : -1}
                      className={selected ? "active" : ""}
                      onClick={() => setActiveToolbarState(state)}
                      onKeyDown={(event) => selectToolbarStateWithKeyboard(event, state)}
                    >{label}<small>{toolbarPreferences[state].length}</small></button>;
                  })}
                </div>
                <section
                  id={`toolbar-controls-${activeToolbarState}`}
                  className="application-settings-toolbar-group"
                  role="tabpanel"
                  aria-labelledby={`toolbar-state-${activeToolbarState}`}
                >
                  <div className="application-settings-toolbar-preview" role="group" aria-label={`${activeToolbarState === "full" ? "Full" : "Shortened"} toolbar preview`} data-toolbar-state={activeToolbarState}>
                    <span className="application-settings-toolbar-preview-label">Preview</span>
                    <div className="application-settings-toolbar-preview-stage">
                      <div className="commandbar application-settings-toolbar-preview-bar" aria-hidden="true">
                        <span className="command-drag-handle" data-preview-control="move"><GripVertical size={16} /></span>
                        <span className="command-collapse" data-preview-control="state" data-toolbar-state-icon={activeToolbarState === "full" ? "collapse" : "expand"}>{activeToolbarState === "full" ? <Minimize2 size={15} /> : <Type size={16} />}</span>
                        <div className="commandbar-content">
                          {toolbarPreferences[activeToolbarState].map((controlId, index) => {
                            const previousControl = toolbarPreferences[activeToolbarState][index - 1];
                            const divided = previousControl && TOOLBAR_CONTROL_GROUP[previousControl] !== TOOLBAR_CONTROL_GROUP[controlId];
                            return <span className="application-settings-toolbar-preview-item" data-control-id={controlId} key={controlId}>
                              {divided && <i className="command-divider" />}
                              {renderToolbarPreviewControl(controlId)}
                            </span>;
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="application-settings-toolbar-controls-heading">
                    <strong>Available controls</strong>
                    <small>The move handle and state switch are always shown.</small>
                  </div>
                  <div className="application-settings-toolbar-controls">
                    {TOOLBAR_SETTINGS_GROUPS.map((group) => <fieldset className="application-settings-toolbar-control-group" key={group.id}>
                      <legend>{group.label}</legend>
                      <div>
                        {group.controls.map((controlId) => {
                          const control = TOOLBAR_SETTINGS_CONTROL_BY_ID.get(controlId)!;
                          const Icon = TOOLBAR_SETTINGS_ICONS[controlId];
                          const checked = toolbarPreferences[activeToolbarState].includes(controlId);
                          const stateLabel = activeToolbarState === "full" ? "full toolbar" : "shortened toolbar";
                          return <label className="application-settings-toolbar-control" key={control.id} title={control.description}>
                            <input
                              type="checkbox"
                              aria-label={`${control.label} in ${stateLabel}`}
                              checked={checked}
                              onChange={(event) => onToolbarPreferencesChange(setToolbarControlEnabled(toolbarPreferences, activeToolbarState, control.id, event.target.checked))}
                            />
                            <Icon size={17} aria-hidden="true" />
                            <strong>{control.label}</strong>
                          </label>;
                        })}
                      </div>
                    </fieldset>)}
                  </div>
                </section>
              </>}
            </section>
          </div>
        </div>
      </section>
    </div>
  );
}
