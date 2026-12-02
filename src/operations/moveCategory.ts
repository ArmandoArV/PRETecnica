import type { Category } from "../domain/category.js";
import {
  CannotMoveIntoDescendantError,
  CannotMoveRootError,
  CategoryNotFoundError,
  InvalidArgumentError,
  InvalidStructureError,
  ParentNotFoundError,
} from "../domain/errors.js";
import { analyzeStructure } from "./analyzeStructure.js";

type DraftCategory = Omit<Category, "subcategories"> & { subcategories: Category[] };

interface IndexEntry {
  readonly node: Category;
  readonly parent: Category | null;
}

/**
 * Fase 4 — Mueve una categoría al final de `subcategories` de otro padre.
 *
 * Inmutable: no toca la estructura recibida. Sólo se copian los nodos en el camino
 * raíz → padre anterior y raíz → padre nuevo; el resto del árbol (incluido el
 * subárbol movido) se comparte por referencia con el original.
 *
 * @throws InvalidArgumentError, InvalidStructureError, CategoryNotFoundError,
 *         CannotMoveRootError, ParentNotFoundError, CannotMoveIntoDescendantError
 */
export function moveCategory(structure: unknown, categoryId: number, newParentId: number): Category {
  assertId(categoryId, "categoryId");
  assertId(newParentId, "newParentId");
  assertValidStructure(structure);

  const index = indexById(structure);

  const moving = index.get(categoryId);
  if (!moving) throw new CategoryNotFoundError(categoryId);
  if (!moving.parent) throw new CannotMoveRootError(categoryId);

  const destination = index.get(newParentId);
  if (!destination) throw new ParentNotFoundError(newParentId);
  if (isSelfOrDescendant(destination, moving.node, index)) {
    throw new CannotMoveIntoDescendantError(categoryId, newParentId);
  }

  return rebuild(structure, index, moving.node, moving.parent, destination.node);
}

function assertId(value: unknown, name: string): asserts value is number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new InvalidArgumentError(`${name} debe ser un entero positivo, se recibió ${String(value)}`);
  }
}

/**
 * Se rechaza ante cualquier anomalía de severidad `error`: con ids duplicados el
 * destino sería ambiguo, con ciclos no hay una copia finita, y escribir sobre un
 * árbol corrupto propaga la corrupción. Los warnings (nombres con espacios,
 * `subcategories` faltante) no impiden mover.
 */
function assertValidStructure(structure: unknown): asserts structure is Category {
  const report = analyzeStructure(structure, { maxAnomalies: 50 });
  if (report.errorCount > 0) {
    const errors = report.anomalies.filter((a) => a.severity === "error");
    throw new InvalidStructureError(report.errorCount, errors);
  }
}

const childrenOf = (node: Category): readonly Category[] => node.subcategories ?? [];

function indexById(root: Category): Map<number, IndexEntry> {
  const index = new Map<number, IndexEntry>();
  const stack: IndexEntry[] = [{ node: root, parent: null }];
  while (stack.length > 0) {
    const entry = stack.pop()!;
    index.set(entry.node.id, entry);
    for (const child of childrenOf(entry.node)) stack.push({ node: child, parent: entry.node });
  }
  return index;
}

function isSelfOrDescendant(
  candidate: IndexEntry,
  ancestor: Category,
  index: Map<number, IndexEntry>,
): boolean {
  for (let entry: IndexEntry | undefined = candidate; entry; ) {
    if (entry.node === ancestor) return true;
    entry = entry.parent ? index.get(entry.parent.id) : undefined;
  }
  return false;
}

function rebuild(
  root: Category,
  index: Map<number, IndexEntry>,
  moving: Category,
  oldParent: Category,
  newParent: Category,
): Category {
  const drafts = new Map<Category, DraftCategory>();
  const draftOf = (node: Category): DraftCategory => {
    let draft = drafts.get(node);
    if (!draft) {
      draft = { ...node, subcategories: [...childrenOf(node)] };
      drafts.set(node, draft);
    }
    return draft;
  };

  const from = draftOf(oldParent).subcategories;
  from.splice(from.indexOf(moving), 1);
  draftOf(newParent).subcategories.push(moving);

  // Reemplaza, subiendo hasta la raíz, cada original por su copia. Si el camino ya
  // fue enlazado por la otra rama (ancestros en común), se corta ahí.
  for (const start of [oldParent, newParent]) {
    let child = start;
    let parent = index.get(child.id)!.parent;
    while (parent) {
      const siblings = draftOf(parent).subcategories;
      const i = siblings.indexOf(child);
      if (i === -1) break;
      siblings[i] = drafts.get(child)!;
      child = parent;
      parent = index.get(child.id)!.parent;
    }
  }

  return drafts.get(root)!;
}
