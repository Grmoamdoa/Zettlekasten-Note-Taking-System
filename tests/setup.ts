import "@testing-library/jest-dom/vitest";
import "fake-indexeddb/auto";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

if (!URL.createObjectURL) URL.createObjectURL = () => "blob:test-object";
if (!URL.revokeObjectURL) URL.revokeObjectURL = () => undefined;

if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
    setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(),
    beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
    lineCap: "round", lineJoin: "round", strokeStyle: "#000", lineWidth: 1,
  })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
}

afterEach(() => cleanup());
