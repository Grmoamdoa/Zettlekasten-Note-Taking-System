import type { Metadata } from "next";
import { PathRailAssembly } from "./path-rail-assembly";

export const metadata: Metadata = {
  title: "Path rail assembly · Lattice",
  description: "An isolated draggable block-and-socket rail assembly sandbox.",
};

export default function PathRailAssemblyPage() {
  return <PathRailAssembly />;
}
