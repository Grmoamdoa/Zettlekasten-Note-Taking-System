import { useEffect } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("../app/pdf-preview", () => ({
  PdfPreview: ({ label, page, presentation, onPageChange, onPageCount }: { label: string; page: number; presentation?: string; onPageChange: (page: number) => void; onPageCount?: (count: number) => void }) => {
    useEffect(() => {
      onPageCount?.(3);
      // Page-count discovery belongs to the PDF document, not the selected page.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [presentation]);
    return <div aria-label={`${label}, mocked PDF ${presentation ?? "object"}`}>
      PDF page {page}
      {presentation !== "template" && presentation !== "peek" && <>
        <button type="button" aria-label="Previous PDF page" disabled={page <= 1} onClick={() => onPageChange(page - 1)} />
        <button type="button" aria-label="Next PDF page" disabled={page >= 3} onClick={() => onPageChange(page + 1)} />
      </>}
    </div>;
  },
}));

import { Workspace } from "../app/workspace";

describe("PDF notebook behavior", () => {
  it("shows a newly created file connection from inside the opened PDF menu", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.upload(screen.getByLabelText("Explorer file input"), new File(["pdf"], "connected-source.pdf", { type: "application/pdf" }));

    await screen.findAllByText("connected-source.pdf");
    if (!screen.queryByRole("tree", { name: "Files and folders" })) await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    const fileRow = within(screen.getByRole("tree", { name: "Files and folders" })).getByText("connected-source.pdf").closest<HTMLElement>("[role=treeitem]")!;
    await user.click(fileRow);
    const explorer = await screen.findByRole("region", { name: "File system" });
    await user.click(within(explorer).getByRole("button", { name: "Link from connected-source.pdf" }));
    const picker = await screen.findByRole("dialog", { name: "Choose a destination" });
    await user.click(within(picker).getAllByRole("button", { name: /A system for connected thought/ })[0]);

    await user.dblClick(within(explorer).getByRole("gridcell", { name: "connected-source.pdf" }));
    const viewer = await screen.findByRole("dialog", { name: "View connected-source.pdf" });
    await user.click(within(viewer).getByRole("button", { name: "Actions for connected-source.pdf" }));
    const connections = within(viewer).getByRole("region", { name: "Connections for connected-source.pdf" });
    expect(within(connections).getByText("A system for connected thought")).toBeInTheDocument();
    expect(within(connections).getByRole("menuitem", { name: "Open connection to A system for connected thought" })).toBeInTheDocument();
  });

  it("creates discovered PDF template pages and exposes direct notebook page controls", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.dblClick(screen.getByTestId("note-systems-note"));

    await user.upload(screen.getByLabelText("Notebook template file input"), new File(["pdf"], "three-pages.pdf", { type: "application/pdf" }));

    const next = await screen.findByRole("button", { name: "Next notebook page" });
    await waitFor(() => expect(next).toBeEnabled());
    expect(screen.getByText("PDF page 1")).toBeInTheDocument();
    await user.click(next);
    expect(await screen.findByText("PDF page 2")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("Interaction model");
  });

  it("keeps whole-document PDF links opening at their legacy page-one fallback", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.upload(screen.getByLabelText("Explorer file input"), new File(["pdf"], "linked-source.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await user.dblClick(screen.getByTestId("note-systems-note"));

    await user.click(screen.getAllByRole("button", { name: "Create deep link" })[0]);
    await user.click(await screen.findByRole("button", { name: /linked-source.pdfFile · Imported Material/ }));
    await user.click(await screen.findByRole("button", { name: "Link whole document" }));
    await user.click(await screen.findByRole("button", { name: /linked-source.pdfLinked material/ }));

    expect(await screen.findByRole("dialog", { name: "View linked-source.pdf" })).toBeInTheDocument();
    expect(screen.getByLabelText("linked-source.pdf, mocked PDF viewer")).toHaveTextContent("PDF page 1");
  });

  it("links a standalone PDF file to an exact page in Focus Preview and the full viewer", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.upload(screen.getByLabelText("Explorer file input"), new File(["pdf"], "citation.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await user.dblClick(screen.getByTestId("note-systems-note"));

    await user.click(screen.getAllByRole("button", { name: "Create deep link" })[0]);
    await user.click(await screen.findByRole("button", { name: /citation.pdfFile · Imported Material/ }));
    const linkPageOne = await screen.findByRole("button", { name: "Link to page 1" });
    const pagePicker = linkPageOne.closest<HTMLElement>("[role=dialog]");
    expect(pagePicker).not.toBeNull();
    await user.click(within(pagePicker!).getByRole("button", { name: "Next PDF page" }));
    await user.click(within(pagePicker!).getByRole("button", { name: "Link to page 2" }));

    const connection = await screen.findByRole("button", { name: /citation.pdf · Page 2Linked material/ });
    connection.focus();
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(await screen.findByLabelText("citation.pdf, mocked PDF peek")).toHaveTextContent("PDF page 2");
    await user.click(screen.getByRole("button", { name: "Close link preview" }));
    await user.click(connection);

    expect(await screen.findByRole("dialog", { name: "View citation.pdf" })).toBeInTheDocument();
    expect(screen.getByLabelText("citation.pdf, mocked PDF viewer")).toHaveTextContent("PDF page 2");
  });

  it("keeps a placed-PDF page link independent of the object's mutable pager", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.dblClick(screen.getByTestId("note-systems-note"));

    await user.upload(screen.getByLabelText("Material file input"), new File(["pdf"], "placed-citation.pdf", { type: "application/pdf" }));
    await user.click(await screen.findByRole("button", { name: /Place as a separate element/ }));
    expect(await screen.findByLabelText("placed-citation.pdf, mocked PDF object")).toHaveTextContent("PDF page 1");
    await user.click(screen.getByTestId("note-stage"));

    await user.click(screen.getAllByRole("button", { name: "Create deep link" })[0]);
    await user.click(await screen.findByRole("button", { name: /placed-citation.pdfPDF · A system for connected thought/ }));
    const linkPageOne = await screen.findByRole("button", { name: "Link to page 1" });
    const pagePicker = linkPageOne.closest<HTMLElement>("[role=dialog]");
    expect(pagePicker).not.toBeNull();
    await user.click(within(pagePicker!).getByRole("button", { name: "Next PDF page" }));
    await user.click(within(pagePicker!).getByRole("button", { name: "Link to page 2" }));

    const objectPreview = screen.getByLabelText("placed-citation.pdf, mocked PDF object");
    const object = objectPreview.closest<HTMLElement>(".attachment-card");
    expect(object).not.toBeNull();
    await user.click(within(object!).getByRole("button", { name: "Next PDF page" }));
    await user.click(within(object!).getByRole("button", { name: "Next PDF page" }));
    expect(objectPreview).toHaveTextContent("PDF page 3");

    await user.click(await screen.findByRole("button", { name: /placed-citation.pdf · Page 2Linked material/ }));
    expect(await screen.findByLabelText("placed-citation.pdf, mocked PDF viewer")).toHaveTextContent("PDF page 2");
  });

  it("keeps existing notebook-page links navigating to their saved page", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.dblClick(screen.getByTestId("note-systems-note"));

    await user.click(screen.getByRole("link", { name: "References preserve the surrounding network." }));

    await waitFor(() => expect(screen.getByRole("navigation", { name: "Current location" })).toHaveTextContent("Source material & excerpts"));
    expect(screen.getByTestId("note-stage")).toHaveTextContent("Imported documents can sit beside interpretation");
  });
});
