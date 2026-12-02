import { describe, expect, it } from "vitest";
import { findCategoryById } from "../src/index.js";
import type { Category } from "../src/domain/category.js";
import { sampleStructure } from "./fixtures/sampleStructure.js";

describe("Fase 2 — findCategoryById", () => {
  it("encuentra un nodo profundo con path, depth, parentId e isLeaf", () => {
    expect(findCategoryById(sampleStructure, 5)).toEqual({
      node: { id: 5, name: "Laptops", active: true, subcategories: [] },
      path: "Electrónica/Computadoras/Laptops",
      depth: 2,
      parentId: 2,
      isLeaf: true,
    });
  });

  it("devuelve la referencia original del nodo (no una copia)", () => {
    const computadoras = sampleStructure.subcategories[0]!;
    expect(findCategoryById(sampleStructure, 2)?.node).toBe(computadoras);
  });

  it("la raíz tiene depth 0 y parentId null", () => {
    expect(findCategoryById(sampleStructure, 1)).toMatchObject({
      path: "Electrónica",
      depth: 0,
      parentId: null,
      isLeaf: false,
    });
  });

  it("un nodo intermedio no es hoja", () => {
    expect(findCategoryById(sampleStructure, 2)).toMatchObject({
      path: "Electrónica/Computadoras",
      depth: 1,
      parentId: 1,
      isLeaf: false,
    });
  });

  it("encuentra nodos inactivos (la búsqueda no filtra por estado)", () => {
    expect(findCategoryById(sampleStructure, 6)).toMatchObject({
      path: "Electrónica/Computadoras/Desktops",
      node: { active: false },
    });
  });

  it("devuelve null si el id no existe", () => {
    expect(findCategoryById(sampleStructure, 999)).toBeNull();
  });

  it("con ids duplicados devuelve el primero en preorden", () => {
    const tree: Category = {
      id: 1,
      name: "R",
      active: true,
      subcategories: [
        {
          id: 2,
          name: "A",
          active: true,
          subcategories: [{ id: 9, name: "Primero", active: true, subcategories: [] }],
        },
        { id: 9, name: "Segundo", active: true, subcategories: [] },
      ],
    };
    expect(findCategoryById(tree, 9)?.path).toBe("R/A/Primero");
  });

  it("no desborda el call stack con árboles muy profundos", () => {
    const depth = 50_000;
    let node: Category = { id: depth, name: `n${depth}`, active: true, subcategories: [] };
    for (let i = depth - 1; i >= 0; i--) {
      node = { id: i, name: `n${i}`, active: true, subcategories: [node] };
    }
    expect(findCategoryById(node, depth)).toMatchObject({
      depth,
      parentId: depth - 1,
      isLeaf: true,
    });
  });
});
