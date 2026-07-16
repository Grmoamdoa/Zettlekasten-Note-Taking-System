import { Transform } from "./workspace-model";

export type GeometryItem = Transform & { id: string };
export type Alignment = "left" | "center" | "right" | "top" | "middle" | "bottom";

const sorted = (items: readonly GeometryItem[], axis: "x" | "y") => [...items].sort((left, right) => left[axis] - right[axis] || left.id.localeCompare(right.id));

export function alignGeometry(items: readonly GeometryItem[], alignment: Alignment): GeometryItem[] {
  if (items.length < 2) return [...items];
  const horizontal = ["left", "center", "right"].includes(alignment);
  const starts = items.map((item) => horizontal ? item.x : item.y);
  const ends = items.map((item) => horizontal ? item.x + item.width : item.y + item.height);
  const target = alignment === "left" || alignment === "top" ? Math.min(...starts) : alignment === "right" || alignment === "bottom" ? Math.max(...ends) : (Math.min(...starts) + Math.max(...ends)) / 2;
  return items.map((item) => {
    if (alignment === "left") return { ...item, x: target };
    if (alignment === "right") return { ...item, x: target - item.width };
    if (alignment === "center") return { ...item, x: target - item.width / 2 };
    if (alignment === "top") return { ...item, y: target };
    if (alignment === "bottom") return { ...item, y: target - item.height };
    return { ...item, y: target - item.height / 2 };
  });
}

export function distributeGeometry(items: readonly GeometryItem[], axis: "horizontal" | "vertical"): GeometryItem[] {
  if (items.length < 3) return [...items];
  const coordinate = axis === "horizontal" ? "x" : "y";
  const size = axis === "horizontal" ? "width" : "height";
  const ordered = sorted(items, coordinate);
  const start = ordered[0][coordinate];
  const end = ordered.at(-1)![coordinate] + ordered.at(-1)![size];
  const occupied = ordered.reduce((total, item) => total + item[size], 0);
  const gap = (end - start - occupied) / (ordered.length - 1);
  let cursor = start;
  const positions = new Map<string, number>();
  ordered.forEach((item) => { positions.set(item.id, cursor); cursor += item[size] + gap; });
  return items.map((item) => ({ ...item, [coordinate]: positions.get(item.id)! }));
}

export function equalizeGeometry(items: readonly GeometryItem[], dimension: "width" | "height"): GeometryItem[] {
  if (items.length < 2) return [...items];
  const value = Math.max(...items.map((item) => item[dimension]));
  return items.map((item) => ({ ...item, [dimension]: value }));
}

export function repeatGeometry(item: GeometryItem, options: { count: number; axis: "horizontal" | "vertical"; gap: number; id: (index: number) => string }): GeometryItem[] {
  const count = Math.max(0, Math.floor(options.count));
  return Array.from({ length: count }, (_, index) => ({
    ...item,
    id: options.id(index),
    x: options.axis === "horizontal" ? item.x + (item.width + options.gap) * (index + 1) : item.x,
    y: options.axis === "vertical" ? item.y + (item.height + options.gap) * (index + 1) : item.y,
  }));
}
