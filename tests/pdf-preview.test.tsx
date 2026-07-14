import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: vi.fn(() => ({
    destroy: vi.fn(async () => undefined),
    promise: Promise.resolve({
      numPages: 2,
      getPage: vi.fn(async () => ({
        getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
        render: vi.fn(() => ({ cancel: vi.fn(), promise: Promise.resolve() })),
      })),
    }),
  })),
}));

import { PdfPreview } from "../app/pdf-preview";

describe("PDF viewer zoom", () => {
  it("supports zoom controls and trackpad pinch zoom around the pointer", async () => {
    const user = userEvent.setup();
    render(<PdfPreview sourceUrl="blob:test-pdf" page={1} label="Research.pdf" presentation="viewer" onPageChange={vi.fn()} />);

    const viewer = screen.getByLabelText("Research.pdf, PDF viewer");
    const controls = within(viewer).getByLabelText("PDF zoom controls");
    const canvas = within(viewer).getByLabelText("Research.pdf, page 1");
    const wrap = canvas.closest<HTMLElement>(".pdf-canvas-wrap")!;
    vi.spyOn(wrap, "getBoundingClientRect").mockReturnValue({
      x: 100, y: 50, left: 100, top: 50, right: 700, bottom: 550,
      width: 600, height: 500, toJSON: () => ({}),
    });
    wrap.scrollLeft = 40;
    wrap.scrollTop = 20;
    const animationFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 1;
    });

    await user.click(within(controls).getByRole("button", { name: "Zoom into PDF" }));
    expect(canvas).toHaveStyle({ width: "120%" });
    expect(within(controls).getByRole("button", { name: "Reset PDF zoom" })).toHaveTextContent("120%");

    await user.click(within(controls).getByRole("button", { name: "Reset PDF zoom" }));
    expect(canvas).toHaveStyle({ width: "100%" });
    expect(wrap.scrollLeft).toBe(0);
    expect(wrap.scrollTop).toBe(0);

    wrap.scrollLeft = 40;
    wrap.scrollTop = 20;
    fireEvent.wheel(wrap, { ctrlKey: true, deltaY: -10, clientX: 300, clientY: 200 });
    await waitFor(() => expect(canvas.style.width).not.toBe("100%"));
    expect(Number.parseFloat(canvas.style.width)).toBeGreaterThan(100);
    expect(wrap.scrollLeft).toBeGreaterThan(40);
    expect(wrap.scrollTop).toBeGreaterThan(20);
    animationFrame.mockRestore();
  });
});
