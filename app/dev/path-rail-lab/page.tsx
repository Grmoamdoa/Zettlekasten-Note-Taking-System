import type { Metadata } from "next";
import { PathRailLab } from "./path-rail-lab";

export const metadata: Metadata = {
  title: "Path rail lab · Lattice",
  description: "An isolated mechanical SVG rail topology lab.",
};

export default function PathRailLabPage() {
  return <PathRailLab />;
}
