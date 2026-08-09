"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

export type ZoomControlMode = "notebook" | "canvas";

type ZoomControlsProps = {
  mode: ZoomControlMode;
  value: number;
  minimum: number;
  maximum: number;
  onZoomChange: (value: number) => void;
  onActualSize: () => void;
  onFit: () => void;
};

const safeId = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, "-");

export function ZoomControls({ mode, value, minimum, maximum, onZoomChange, onActualSize, onFit }: ZoomControlsProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const rawId = useId();
  const popoverId = `zoom-popover-${safeId(rawId)}`;
  const valueLabel = mode === "canvas" ? "Canvas zoom percentage" : "Notebook zoom percentage";
  const fitLabel = mode === "canvas" ? "Fit content" : "Fit page";
  const controlLabel = mode === "canvas" ? "Canvas zoom controls" : "Notebook zoom controls";

  const restoreTriggerFocus = useCallback(() => {
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  const closePopover = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) restoreTriggerFocus();
  }, [restoreTriggerFocus]);

  const openPopover = useCallback(() => {
    setOpen(true);
    window.requestAnimationFrame(() => sliderRef.current?.focus());
  }, []);

  const commitDraft = useCallback((raw: string | null) => {
    setDraft(null);
    if (raw === null || !raw.trim()) return;
    const next = Number(raw);
    if (Number.isFinite(next)) onZoomChange(next);
  }, [onZoomChange]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) return;
      // Outside clicks should close the disclosure but leave focus where the
      // user clicked so editing and canvas transforms remain uninterrupted.
      closePopover(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [closePopover, open]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closePopover(true);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [closePopover, open]);

  return (
    <div ref={rootRef} className={`zoom-controls ${open ? "is-open" : ""}`} role="group" aria-label={controlLabel} data-testid="zoom-controls">
      {open && <div ref={(element) => { if (element) element.dataset.zoomPopover = "true"; }} id={popoverId} className="zoom-popover" role="dialog" aria-label={`${controlLabel} menu`} data-testid="zoom-popover">
        <div className="zoom-popover-row zoom-slider-row" data-testid="zoom-slider-row">
          <kbd aria-label="Command minus shortcut">⌘−</kbd>
          <input ref={sliderRef} aria-label={`${controlLabel} slider`} type="range" min={minimum} max={maximum} step="1" value={value} onInput={(event) => onZoomChange(Number(event.currentTarget.value))} />
          <kbd aria-label="Command plus shortcut">⌘+</kbd>
        </div>
        <div className="zoom-popover-row zoom-actions-row" data-testid="zoom-actions-row">
          <button type="button" aria-label="Actual size" onClick={() => { onActualSize(); closePopover(true); }}><span>Actual size</span><kbd>⌘0</kbd></button>
          <button type="button" aria-label={fitLabel} onClick={() => { onFit(); closePopover(true); }}><span>{fitLabel}</span><kbd>⌘E</kbd></button>
        </div>
      </div>}
      <div className="zoom-trigger" data-testid="zoom-trigger">
        <input
          aria-label={valueLabel}
          className="zoom-value-input"
          type="number"
          min={minimum}
          max={maximum}
          step="1"
          inputMode="numeric"
          value={draft ?? String(value)}
          onFocus={(event) => { setDraft(String(value)); event.currentTarget.select(); }}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onBlur={(event) => commitDraft(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commitDraft(event.currentTarget.value);
              event.currentTarget.blur();
            } else if (event.key === "Escape") {
              event.preventDefault();
              setDraft(null);
              event.currentTarget.blur();
              if (open) closePopover(true);
            }
          }}
        />
        <span aria-hidden="true">%</span>
        <button
          ref={triggerRef}
          type="button"
          className="zoom-trigger-toggle"
          aria-label={open ? "Close zoom controls" : "Open zoom controls"}
          aria-expanded={open}
          aria-controls={popoverId}
          aria-haspopup="dialog"
          onClick={() => { if (open) closePopover(false); else openPopover(); }}
        >{open ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}</button>
      </div>
    </div>
  );
}
