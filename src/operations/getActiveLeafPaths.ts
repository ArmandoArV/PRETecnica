import type { Category } from "../domain/category.js";
import {
  extendPath,
  sortPaths,
  toSegments,
  type PathNode,
  type PathSegments,
} from "../domain/paths.js";

export function getActiveLeafPaths(root: Category): string[] {
  const leaves: PathSegments[] = [];
  const stack: Array<{ node: Category; parentPath: PathNode | null }> = [
    { node: root, parentPath: null },
  ];

  while (stack.length > 0) {
    const { node, parentPath } = stack.pop()!;
    if (!node.active) continue; // poda: nodo o ancestro inactivo

    const path = extendPath(parentPath, node.name);
    if (node.subcategories.length === 0) {
      leaves.push(toSegments(path));
      continue;
    }
    for (const child of node.subcategories) {
      stack.push({ node: child, parentPath: path });
    }
  }

  return sortPaths(leaves);
}
