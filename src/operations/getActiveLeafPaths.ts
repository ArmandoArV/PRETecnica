import type { Category } from "../domain/category.js";
import { sortPaths, toSegments, type PathSegments } from "../domain/paths.js";
import { walkTree } from "../domain/traversal.js";

export function getActiveLeafPaths(root: Category): string[] {
  const leaves: PathSegments[] = [];

  walkTree(root, ({ node, path }) => {
    if (!node.active) return "skip"; // poda: nodo o ancestro inactivo
    if (node.subcategories.length === 0) leaves.push(toSegments(path));
  });

  return sortPaths(leaves);
}
