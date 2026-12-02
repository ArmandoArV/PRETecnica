import type { Category } from "../domain/category.js";
import { joinPath, toSegments } from "../domain/paths.js";
import { walkTree } from "../domain/traversal.js";

export interface CategoryLookup {
  readonly node: Category;
  readonly path: string;
  readonly depth: number;
  readonly parentId: number | null;
  readonly isLeaf: boolean;
}

/**
 * Devuelve `null` si el id no existe: no encontrar es un resultado esperado de
 * una consulta, no un error. Con ids duplicados gana el primero en preorden.
 */
export function findCategoryById(root: Category, id: number): CategoryLookup | null {
  let result: CategoryLookup | null = null;

  walkTree(root, ({ node, parent, depth, path }) => {
    if (node.id !== id) return "continue";
    result = {
      node,
      path: joinPath(toSegments(path)),
      depth,
      parentId: parent?.id ?? null,
      isLeaf: node.subcategories.length === 0,
    };
    return "stop";
  });

  return result;
}
