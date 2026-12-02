import { describe, expect, it } from "vitest";
import {
  CannotMoveIntoDescendantError,
  CannotMoveRootError,
  CategoryNotFoundError,
  DomainError,
  DomainErrorCode,
  InvalidArgumentError,
  InvalidStructureError,
  ParentNotFoundError,
  findCategoryById,
  moveCategory,
  type Category,
} from "../src/index.js";
import { sampleStructure } from "./fixtures/sampleStructure.js";

function deepFreeze<T>(value: T): T {
  const stack: unknown[] = [value];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current && typeof current === "object" && !Object.isFrozen(current)) {
      Object.freeze(current);
      stack.push(...Object.values(current));
    }
  }
  return value;
}

const tree = deepFreeze(structuredClone(sampleStructure) as Category);
const ids = (node: Category) => node.subcategories.map((c) => c.id);

describe("Fase 4 — moveCategory", () => {
  describe("movimientos válidos", () => {
    it("mueve una categoría al final de subcategories del nuevo padre", () => {
      const result = moveCategory(tree, 4, 2);
      expect(ids(result)).toEqual([2, 3]);
      expect(ids(result.subcategories[0]!)).toEqual([5, 6, 4]);
      expect(findCategoryById(result, 4)).toMatchObject({
        path: "Electrónica/Computadoras/Accesorios",
        parentId: 2,
        depth: 2,
      });
    });

    it("no muta la estructura original (está congelada y queda igual)", () => {
      const before = structuredClone(tree);
      moveCategory(tree, 4, 2);
      expect(tree).toEqual(before);
    });

    it("comparte por referencia lo que no cambió (structural sharing)", () => {
      const result = moveCategory(tree, 4, 2);
      expect(result).not.toBe(tree);
      expect(result.subcategories[0]).not.toBe(tree.subcategories[0]); // padre nuevo: copiado
      expect(result.subcategories[1]).toBe(tree.subcategories[1]); // Celulares: intacto
      expect(result.subcategories[0]!.subcategories[2]).toBe(tree.subcategories[2]); // el movido
    });

    it("mueve un subárbol completo, con sus hijos", () => {
      const result = moveCategory(tree, 2, 3);
      expect(findCategoryById(result, 5)?.path).toBe("Electrónica/Celulares/Computadoras/Laptops");
    });

    it("mueve hacia un ancestro (subir de nivel)", () => {
      const result = moveCategory(tree, 5, 1);
      expect(ids(result)).toEqual([2, 3, 4, 5]);
      expect(ids(result.subcategories[0]!)).toEqual([6]);
    });

    it("mover al mismo padre lo deja al final", () => {
      expect(ids(moveCategory(tree, 2, 1))).toEqual([3, 4, 2]);
    });

    it("acepta estructuras que sólo tienen warnings", () => {
      const raw = {
        id: 1,
        name: " Raíz ",
        active: true,
        subcategories: [{ id: 2, name: "A", active: true }, { id: 3, name: "B", active: true, subcategories: [] }],
      };
      const result = moveCategory(raw, 3, 2);
      expect(ids(result)).toEqual([2]);
      expect(ids(result.subcategories[0]!)).toEqual([3]);
      expect(raw.subcategories[0]).not.toHaveProperty("subcategories");
    });

    it("no desborda el stack moviendo en un árbol de 50 000 niveles", () => {
      const depth = 50_000;
      let chain: Category = { id: depth + 1, name: `n${depth}`, active: true, subcategories: [] };
      for (let i = depth - 1; i >= 0; i--) {
        chain = { id: i + 1, name: `n${i}`, active: true, subcategories: [chain] };
      }
      const result = moveCategory(chain, depth + 1, 1);
      expect(findCategoryById(result, depth + 1)).toMatchObject({ depth: 1, parentId: 1 });
      expect(findCategoryById(chain, depth + 1)).toMatchObject({ depth }); // original intacto
    });
  });

  describe("movimientos inválidos", () => {
    const expectError = (fn: () => unknown, type: new (...args: never[]) => DomainError, code: string) => {
      try {
        fn();
      } catch (error) {
        expect(error).toBeInstanceOf(type);
        expect(error).toBeInstanceOf(DomainError);
        expect((error as DomainError).code).toBe(code);
        return error as DomainError;
      }
      throw new Error("se esperaba que lanzara");
    };

    it("no se puede mover la raíz", () => {
      expectError(() => moveCategory(tree, 1, 2), CannotMoveRootError, DomainErrorCode.CANNOT_MOVE_ROOT);
    });

    it("no se puede mover debajo de sí misma", () => {
      const error = expectError(
        () => moveCategory(tree, 2, 2),
        CannotMoveIntoDescendantError,
        DomainErrorCode.CANNOT_MOVE_INTO_DESCENDANT,
      );
      expect(error.message).toMatch(/sí misma/);
    });

    it("no se puede mover debajo de un descendiente", () => {
      expectError(
        () => moveCategory(tree, 2, 5),
        CannotMoveIntoDescendantError,
        DomainErrorCode.CANNOT_MOVE_INTO_DESCENDANT,
      );
    });

    it("el padre destino debe existir", () => {
      expectError(() => moveCategory(tree, 4, 999), ParentNotFoundError, DomainErrorCode.PARENT_NOT_FOUND);
    });

    it("la categoría a mover debe existir", () => {
      expectError(() => moveCategory(tree, 999, 2), CategoryNotFoundError, DomainErrorCode.CATEGORY_NOT_FOUND);
    });

    it.each([0, -1, 1.5, NaN, "4"])("rechaza ids inválidos como argumento (%s)", (bad) => {
      expectError(() => moveCategory(tree, bad as number, 2), InvalidArgumentError, DomainErrorCode.INVALID_ARGUMENT);
      expectError(() => moveCategory(tree, 4, bad as number), InvalidArgumentError, DomainErrorCode.INVALID_ARGUMENT);
    });

    it("rechaza una estructura con ids duplicados e informa las anomalías", () => {
      const raw = {
        id: 1,
        name: "R",
        active: true,
        subcategories: [
          { id: 2, name: "A", active: true, subcategories: [] },
          { id: 2, name: "B", active: true, subcategories: [] },
          { id: 3, name: "C", active: true, subcategories: [] },
        ],
      };
      const error = expectError(
        () => moveCategory(raw, 3, 2),
        InvalidStructureError,
        DomainErrorCode.INVALID_STRUCTURE,
      ) as InvalidStructureError;
      expect(error.errorCount).toBe(1);
      expect(error.anomalies[0]).toMatchObject({ code: "DUPLICATE_ID", id: 2 });
    });

    it("rechaza una estructura con ciclos sin entrar en loop", () => {
      const a: { id: number; name: string; active: boolean; subcategories: unknown[] } = {
        id: 2,
        name: "A",
        active: true,
        subcategories: [],
      };
      a.subcategories.push(a);
      const raw = { id: 1, name: "R", active: true, subcategories: [a, { id: 3, name: "C", active: true, subcategories: [] }] };
      expectError(() => moveCategory(raw, 3, 2), InvalidStructureError, DomainErrorCode.INVALID_STRUCTURE);
    });

    it("rechaza una estructura que no es un árbol", () => {
      expectError(() => moveCategory(null, 3, 2), InvalidStructureError, DomainErrorCode.INVALID_STRUCTURE);
    });
  });
});
