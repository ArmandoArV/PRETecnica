import { PATH_SEPARATOR } from "./category.js";

export type PathSegments = readonly string[];

export interface PathNode {
  readonly name: string;
  readonly parent: PathNode | null;
}

export function extendPath(parent: PathNode | null, name: string): PathNode {
  return { name, parent };
}

export function toSegments(path: PathNode | null): string[] {
  const segments: string[] = [];
  for (let p = path; p !== null; p = p.parent) segments.push(p.name);
  return segments.reverse();
}

export function joinPath(segments: PathSegments): string {
  return segments.join(PATH_SEPARATOR);
}

const collator = new Intl.Collator("es", {
  sensitivity: "base",
  numeric: true,
});

export function comparePaths(a: PathSegments, b: PathSegments): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const cmp = collator.compare(a[i]!, b[i]!);
    if (cmp !== 0) return cmp;
  }
  if (a.length !== b.length) return a.length - b.length;
  const ja = joinPath(a);
  const jb = joinPath(b);
  return ja < jb ? -1 : ja > jb ? 1 : 0;
}

export function sortPaths(paths: PathSegments[]): string[] {
  return [...paths].sort(comparePaths).map(joinPath);
}
