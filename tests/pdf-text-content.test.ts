import { describe, expect, it, vi } from "vitest";
import { readPdfTextContent } from "../app/pdf-text-content";

function readerFor(chunks: Array<{ items: Array<{ str: string }> }>) {
  let index = 0;
  const reader = {
    read: vi.fn(async () => index < chunks.length ? { done: false, value: chunks[index++] } : { done: true }),
    cancel: vi.fn(async () => undefined),
    releaseLock: vi.fn(),
  };
  return { reader, stream: { getReader: vi.fn(() => reader) } };
}

describe("readPdfTextContent", () => {
  it("consumes getReader streams without requiring async iteration", async () => {
    const { reader, stream } = readerFor([
      { items: [{ str: "Reference:" }] },
      { items: [{ str: "Comments:" }] },
    ]);
    const getTextContent = vi.fn(async () => ({ items: [{ str: "fallback" }] }));

    const result = await readPdfTextContent({ streamTextContent: () => stream, getTextContent });

    expect(result.items.map((item) => item.str)).toEqual(["Reference:", "Comments:"]);
    expect(getTextContent).not.toHaveBeenCalled();
    expect(reader.releaseLock).toHaveBeenCalledOnce();
  });

  it("releases the stream lock when reading fails", async () => {
    const failure = new Error("stream failed");
    const reader = {
      read: vi.fn(async () => { throw failure; }),
      releaseLock: vi.fn(),
    };

    await expect(readPdfTextContent({ streamTextContent: () => ({ getReader: () => reader }) })).rejects.toBe(failure);
    expect(reader.releaseLock).toHaveBeenCalledOnce();
  });

  it("cancels an active reader and rejects with AbortError", async () => {
    const abort = new AbortController();
    let resolveRead!: (result: { done: boolean }) => void;
    const reader = {
      read: vi.fn(() => new Promise<{ done: boolean }>((resolve) => { resolveRead = resolve; })),
      cancel: vi.fn(async () => {
        resolveRead({ done: true });
      }),
      releaseLock: vi.fn(),
    };

    const reading = readPdfTextContent({ streamTextContent: () => ({ getReader: () => reader }) }, abort.signal);
    abort.abort();

    await expect(reading).rejects.toMatchObject({ name: "AbortError" });
    expect(reader.cancel).toHaveBeenCalledOnce();
    expect(reader.releaseLock).toHaveBeenCalledOnce();
  });

  it("keeps the compatibility fallback for pure XFA and minimal page doubles", async () => {
    const getTextContent = vi.fn(async () => ({ items: [{ str: "XFA label" }] }));
    const streamTextContent = vi.fn(() => ({ getReader: vi.fn() }));

    const xfa = await readPdfTextContent({ isPureXfa: true, streamTextContent, getTextContent });
    const minimal = await readPdfTextContent({ getTextContent });

    expect(xfa.items[0]?.str).toBe("XFA label");
    expect(minimal.items[0]?.str).toBe("XFA label");
    expect(streamTextContent).not.toHaveBeenCalled();
  });
});
