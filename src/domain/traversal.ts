import type { Category } from "./category.js";
import { extendPath, type PathNode } from "./paths.js";

export interface VisitContext {
  readonly node: Category;
  readonly parent: Category | null;
  readonly depth: number;
  readonly path: PathNode;
}

export type VisitAction = "continue" | "skip" | "stop";

interface Frame {
  readonly node: Category;
  readonly parent: Category | null;
  readonly depth: number;
  readonly parentPath: PathNode | null;
}

export function walkTree(
  root: Category,
  visit: (ctx: VisitContext) => VisitAction | void,
): void {
  const stack: Frame[] = [{ node: root, parent: null, depth: 0, parentPath: null }];

  while (stack.length > 0) {
    const { node, parent, depth, parentPath } = stack.pop()!;
    const path = extendPath(parentPath, node.name);

    const action = visit({ node, parent, depth, path }) ?? "continue";
    if (action === "stop") return;
    if (action === "skip") continue;

    const children = node.subcategories;
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push({ node: children[i]!, parent: node, depth: depth + 1, parentPath: path });
    }
  }
}
