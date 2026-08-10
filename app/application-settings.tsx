"use client";

import { Check, Monitor, X } from "lucide-react";
import { KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from "react";
import type { UiSize } from "./interface-settings";

type SettingsCategoryId = "interface" | "editor" | "canvas" | "storage" | "shortcuts";

type SettingsCategory = {
  id: SettingsCategoryId;
  label: string;
  description: string;
  available: boolean;
  icon: typeof Monitor;
};

const SETTINGS_CATEGORIES: SettingsCategory[] = [
  { id: "interface", label: "Interface", description: "Application controls and display", available: true, icon: Monitor },
];

const UI_SIZE_CARDS: Array<{ id: UiSize; label: string }> = [
  { id: "compact", label: "Compact" },
  { id: "standard", label: "Standard" },
  { id: "large", label: "Large" },
];

const focusableSelector = "button:not([disabled]):not([tabindex='-1']), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])";

type ApplicationSettingsDialogProps = {
  uiSize: UiSize;
  onUiSizeChange: (size: UiSize) => void;
  onClose: () => void;
};

export function ApplicationSettingsDialog({ uiSize, onUiSizeChange, onClose }: ApplicationSettingsDialogProps) {
  const dialogRef = useRef<HTMLElement>(null);
  const standardCardRef = useRef<HTMLButtonElement>(null);
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>("interface");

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
        (selectedCard ?? standardCardRef.current)?.focus();
      });
    };
    document.addEventListener("focusin", containFocus);
    return () => document.removeEventListener("focusin", containFocus);
  }, [uiSize]);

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
                    className={`application-settings-category ${selected ? "active" : ""}`}
                    onClick={() => category.available && setActiveCategory(category.id)}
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

              {activeCategory === "interface" ? <fieldset className="application-settings-group">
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
              </fieldset> : <div className="application-settings-placeholder" role="status"><strong>{activeCategoryDetails.label} settings are coming soon.</strong><p>The category is reserved for a future application-wide preference group.</p></div>}
            </section>
          </div>
        </div>
      </section>
    </div>
  );
}
