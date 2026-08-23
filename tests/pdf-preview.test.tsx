import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pdfjsMock = vi.hoisted(() => ({
  GlobalWorkerOptions: { workerSrc: "" },
  PasswordResponses: { NEED_PASSWORD: 1, INCORRECT_PASSWORD: 2 },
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

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => pdfjsMock);

import { PdfPreview } from "../app/pdf-preview";

describe("PDF viewer zoom", () => {
  beforeEach(() => {
    pdfjsMock.getDocument.mockClear();
  });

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

    expect(canvas).toHaveStyle({ width: "100%", height: "100%", position: "absolute", inset: "0", maxWidth: "none", maxHeight: "none", objectFit: "contain" });
    expect(wrap).toHaveStyle({ placeItems: "center" });
    const fitControls = within(viewer).getByLabelText("PDF fit controls");
    expect(within(fitControls).getByRole("button", { name: "Whole page" })).toHaveAttribute("aria-pressed", "true");

    await user.click(within(fitControls).getByRole("button", { name: "Fit width" }));
    expect(canvas).toHaveStyle({ width: "100%", height: "auto", position: "relative", inset: "auto" });
    expect(wrap).toHaveStyle({ placeItems: "start" });
    expect(within(fitControls).getByRole("button", { name: "Fit width" })).toHaveAttribute("aria-pressed", "true");

    await user.click(within(fitControls).getByRole("button", { name: "Whole page" }));
    expect(canvas).toHaveStyle({ width: "100%", height: "100%", position: "absolute", inset: "0" });
    expect(wrap).toHaveStyle({ placeItems: "center" });

    await user.click(within(controls).getByRole("button", { name: "Zoom into PDF" }));
    expect(canvas).toHaveStyle({ width: "120%", height: "120%", position: "relative", inset: "auto", maxWidth: "none", maxHeight: "none" });
    expect(wrap).toHaveStyle({ placeItems: "start" });
    expect(within(controls).getByRole("button", { name: "Reset PDF zoom" })).toHaveTextContent("120%");
    expect(within(fitControls).getByRole("button", { name: "Whole page" })).toHaveAttribute("aria-pressed", "false");

    await user.click(within(controls).getByRole("button", { name: "Reset PDF zoom" }));
    expect(canvas).toHaveStyle({ width: "100%", height: "100%", objectFit: "contain" });
    expect(wrap).toHaveStyle({ placeItems: "center" });
    expect(wrap.scrollLeft).toBe(0);
    expect(wrap.scrollTop).toBe(0);
    expect(within(fitControls).getByRole("button", { name: "Whole page" })).toHaveAttribute("aria-pressed", "true");

    wrap.scrollLeft = 40;
    wrap.scrollTop = 20;
    fireEvent.wheel(wrap, { ctrlKey: true, deltaY: -10, clientX: 300, clientY: 200 });
    await waitFor(() => expect(canvas.style.width).not.toBe("100%"));
    expect(Number.parseFloat(canvas.style.width)).toBeGreaterThan(100);
    expect(wrap.scrollLeft).toBeGreaterThan(40);
    expect(wrap.scrollTop).toBeGreaterThan(20);
    animationFrame.mockRestore();
  });

  it("materializes blob-backed PDFs as bytes and uses the emitted legacy worker", async () => {
    const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      arrayBuffer: async () => bytes.slice().buffer,
    } as Response);

    render(<PdfPreview sourceUrl="blob:persisted-pdf" page={1} label="Persisted.pdf" onPageChange={vi.fn()} />);
    await waitFor(() => expect(pdfjsMock.getDocument).toHaveBeenCalledTimes(1));

    const call = pdfjsMock.getDocument.mock.calls[0] as unknown as [unknown];
    const source = call[0] as { data?: Uint8Array };
    expect(source.data).toBeInstanceOf(Uint8Array);
    expect(Array.from(source.data ?? [])).toEqual(Array.from(bytes));
    expect(pdfjsMock.GlobalWorkerOptions.workerSrc).toMatch(/pdf\.worker\.min\.mjs/);
    expect(pdfjsMock.GlobalWorkerOptions.workerSrc).toMatch(/legacy/);
    fetchMock.mockRestore();
  });

  it("shows an accessible password prompt and retries after an incorrect password", async () => {
    const loadingTask: {
      onPassword?: (updatePassword: (password: string) => void, reason: number) => void;
      destroy: ReturnType<typeof vi.fn>;
      promise: Promise<never>;
    } = {
      destroy: vi.fn(async () => undefined),
      promise: new Promise<never>(() => undefined),
    };
    pdfjsMock.getDocument.mockImplementationOnce(() => loadingTask as never);

    const user = userEvent.setup();
    render(<PdfPreview sourceUrl="https://example.test/protected.pdf" page={1} label="Protected.pdf" onPageChange={vi.fn()} />);
    await waitFor(() => expect(loadingTask.onPassword).toBeTypeOf("function"));

    const firstUpdate = vi.fn();
    act(() => loadingTask.onPassword?.(firstUpdate, 1));
    const prompt = screen.getByRole("form", { name: "Password required for Protected.pdf" });
    const passwordInput = within(prompt).getByLabelText("PDF password");
    await user.type(passwordInput, "wrong-password");
    await user.click(within(prompt).getByRole("button", { name: "Unlock PDF" }));
    expect(firstUpdate).toHaveBeenCalledWith("wrong-password");

    const retryUpdate = vi.fn();
    act(() => loadingTask.onPassword?.(retryUpdate, 2));
    expect(within(screen.getByRole("form", { name: "Password required for Protected.pdf" })).getByRole("alert")).toHaveTextContent("incorrect");
    await user.type(screen.getByLabelText("PDF password"), "correct-password");
    await user.click(screen.getByRole("button", { name: "Unlock PDF" }));
    expect(retryUpdate).toHaveBeenCalledWith("correct-password");
  });
});
