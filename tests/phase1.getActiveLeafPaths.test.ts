import { describe, expect, it } from "vitest";
import { getActiveLeafPaths } from "../src/index.js";
import type { Category } from "../src/domain/category.js";
import { buildDeepChain, sampleStructure } from "./fixtures/sampleStructure.js";

const leaf = (id: number, name: string, active = true): Category => ({
  id,
  name,
  active,
  subcategories: [],
});

describe("Fase 1 — getActiveLeafPaths", () => {
  it("devuelve las rutas de hojas activas del ejemplo, ordenadas", () => {
    expect(getActiveLeafPaths(sampleStructure)).toEqual([
      "Electrónica/Accesorios",
      "Electrónica/Celulares",
      "Electrónica/Computadoras/Laptops",
    ]);
  });

  it("excluye una hoja inactiva", () => {
    expect(getActiveLeafPaths(sampleStructure)).not.toContain(
      "Electrónica/Computadoras/Desktops",
    );
  });

  it("poda toda la rama si un ancestro está inactivo", () => {
    const tree: Category = {
      ...sampleStructure,
      subcategories: sampleStructure.subcategories.map((c) =>
        c.id === 2 ? { ...c, active: false } : c,
      ),
    };
    expect(getActiveLeafPaths(tree)).toEqual([
      "Electrónica/Accesorios",
      "Electrónica/Celulares",
    ]);
  });

  it("un nodo intermedio activo cuyos hijos están todos inactivos no es hoja", () => {
    const tree: Category = {
      id: 1,
      name: "Root",
      active: true,
      subcategories: [
        {
          id: 2,
          name: "Padre",
          active: true,
          subcategories: [leaf(3, "Hijo", false)],
        },
        leaf(4, "Otra"),
      ],
    };
    expect(getActiveLeafPaths(tree)).toEqual(["Root/Otra"]);
  });

  it("raíz inactiva → lista vacía", () => {
    expect(getActiveLeafPaths({ ...sampleStructure, active: false })).toEqual(
      [],
    );
  });

  it("raíz activa sin hijos es en sí misma una hoja", () => {
    expect(getActiveLeafPaths(leaf(1, "Solo"))).toEqual(["Solo"]);
  });

  it("ordena alfabéticamente sin importar el orden de entrada ni mayúsculas/acentos", () => {
    const tree: Category = {
      id: 1,
      name: "R",
      active: true,
      subcategories: [
        leaf(2, "zeta"),
        leaf(3, "Árbol"),
        leaf(4, "beta"),
        leaf(5, "Alfa"),
      ],
    };
    expect(getActiveLeafPaths(tree)).toEqual([
      "R/Alfa",
      "R/Árbol",
      "R/beta",
      "R/zeta",
    ]);
  });

  it("ordena por segmento: un prefijo va antes que sus extensiones", () => {
    const tree: Category = {
      id: 1,
      name: "R",
      active: true,
      subcategories: [
        { id: 2, name: "A B", active: true, subcategories: [leaf(3, "x")] },
        { id: 4, name: "A", active: true, subcategories: [leaf(5, "z")] },
      ],
    };
    expect(getActiveLeafPaths(tree)).toEqual(["R/A/z", "R/A B/x"]);
  });

  it("no desborda el call stack con árboles muy profundos", () => {
    const depth = 50_000;
    const paths = getActiveLeafPaths(buildDeepChain(depth));
    expect(paths).toHaveLength(1);
    expect(paths[0]!.endsWith(`/n${depth}`)).toBe(true);
  });
});
