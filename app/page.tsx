import type { Metadata } from "next";
import { Workspace } from "./workspace";

export const metadata: Metadata = {
  title: "Lattice — Connected notes",
  description: "A local-first workspace for connected notes, pages, drawings, and source material.",
};

export default function Home() {
  return <Workspace />;
}
