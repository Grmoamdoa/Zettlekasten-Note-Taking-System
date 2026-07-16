import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Workspace } from "../app/workspace";

const openSidebar = async (user: ReturnType<typeof userEvent.setup>) => {
  if (!screen.queryByRole("complementary", { name: "Workspace" })) {
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  }
};

describe("standalone image viewer", () => {
  it("opens local images in-app with button and trackpad zoom", async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await waitFor(() => expect(document.querySelector(".dashboard-content")).toHaveAttribute("aria-busy", "false"));
    await openSidebar(user);
    await screen.findByRole("tree", { name: "Files and folders" });
    await user.upload(screen.getByLabelText("Explorer file input"), new File(["image"], "diagram.png", { type: "image/png" }));

    await screen.findAllByText("diagram.png");
    if (!screen.queryByRole("tree", { name: "Files and folders" })) await openSidebar(user);
    const fileName = within(screen.getByRole("tree", { name: "Files and folders" })).getByText("diagram.png");
    await user.click(fileName.closest<HTMLElement>("[role=treeitem]")!);
    const explorer = await screen.findByRole("region", { name: "File system" });
    await user.dblClick(within(explorer).getByRole("gridcell", { name: "diagram.png" }));

    const viewer = await screen.findByRole("dialog", { name: "View diagram.png" });
    const image = within(viewer).getByRole("img", { name: "diagram.png" });
    const scroll = image.closest<HTMLElement>(".media-viewer-scroll")!;
    vi.spyOn(scroll, "getBoundingClientRect").mockReturnValue({
      x: 100, y: 50, left: 100, top: 50, right: 700, bottom: 550,
      width: 600, height: 500, toJSON: () => ({}),
    });
    const animationFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 1;
    });

    await user.click(within(viewer).getByRole("button", { name: "Zoom into image" }));
    expect(image).toHaveStyle({ width: "120%" });
    fireEvent.wheel(scroll, { ctrlKey: true, deltaY: -10, clientX: 300, clientY: 200 });
    await waitFor(() => expect(Number.parseFloat(image.style.width)).toBeGreaterThan(120));

    await user.click(within(viewer).getByRole("button", { name: "Reset image zoom" }));
    expect(image).toHaveStyle({ width: "100%" });
    animationFrame.mockRestore();
  });
});
