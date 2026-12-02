import { describe, expect, it } from "vitest";
import { analyzeStructure, AnomalyCode, type Anomaly } from "../src/index.js";
import { sampleStructure } from "./fixtures/sampleStructure.js";

type Raw = Record<string, unknown>;
const node = (id: unknown, name: unknown, subcategories: unknown = [], active: unknown = true): Raw => ({
  id,
  name,
  active,
  subcategories,
});
const codes = (anomalies: Anomaly[]) => anomalies.map((a) => a.code);

describe("Fase 3 — analyzeStructure", () => {
  describe("estructura válida", () => {
    it("reporta rutas, conteos y profundidad sin anomalías", () => {
      expect(analyzeStructure(sampleStructure)).toEqual({
        activeLeafPaths: [
          "Electrónica/Accesorios",
          "Electrónica/Celulares",
          "Electrónica/Computadoras/Laptops",
        ],
        totalValidNodes: 6,
        activeNodes: 5,
        inactiveNodes: 1,
        maxDepth: 2,
        anomalies: [],
        anomalyCount: 0,
        errorCount: 0,
        anomaliesTruncated: false,
      });
    });

    it("cuenta los nodos de ramas inactivas aunque no aporten rutas", () => {
      const report = analyzeStructure(node(1, "R", [node(2, "Off", [node(3, "Hijo")], false)]));
      expect(report.activeLeafPaths).toEqual([]);
      expect(report).toMatchObject({ totalValidNodes: 3, activeNodes: 2, inactiveNodes: 1, maxDepth: 2 });
    });
  });

  describe("nodos inválidos", () => {
    it("reporta un hijo null/undefined con el path del padre y sigue procesando", () => {
      const report = analyzeStructure(node(1, "R", [null, node(2, "A"), undefined]));
      expect(report.activeLeafPaths).toEqual(["R/A"]);
      expect(report.anomalies).toEqual([
        { code: AnomalyCode.NULL_CHILD, severity: "error", id: null, path: "R", detail: "subcategories[0] es null" },
        { code: AnomalyCode.NULL_CHILD, severity: "error", id: null, path: "R", detail: "subcategories[2] es undefined" },
      ]);
    });

    it("reporta hijos que no son objetos", () => {
      const report = analyzeStructure(node(1, "R", [42, "x", [], node(2, "A")]));
      expect(codes(report.anomalies)).toEqual(Array(3).fill(AnomalyCode.INVALID_NODE));
      expect(report.activeLeafPaths).toEqual(["R/A"]);
    });

    it("raíz null o no-objeto → reporte vacío con una anomalía, sin lanzar", () => {
      for (const input of [null, undefined, 5, "x", []]) {
        const report = analyzeStructure(input);
        expect(report).toMatchObject({ totalValidNodes: 0, maxDepth: null, activeLeafPaths: [] });
        expect(report.anomalies).toHaveLength(1);
        expect(report.anomalies[0]!.path).toBeNull();
      }
    });

    it("id inválido: reporta, excluye el nodo del conteo, pero procesa sus hijos", () => {
      const report = analyzeStructure(node(1, "R", [node("2", "A", [node(3, "B")]), node(4, "C")]));
      expect(report.anomalies).toEqual([
        expect.objectContaining({ code: AnomalyCode.INVALID_ID, id: null, path: "R/A" }),
      ]);
      expect(report.totalValidNodes).toBe(3); // R, B, C
      expect(report.activeLeafPaths).toEqual(["R/C"]); // B cuelga de un ancestro inválido
    });

    it.each([0, -1, 1.5, NaN, undefined])("id %s es inválido", (id) => {
      expect(codes(analyzeStructure(node(id, "R")).anomalies)).toContain(AnomalyCode.INVALID_ID);
    });

    it("nombre vacío o no-string es error; el path usa un marcador", () => {
      const report = analyzeStructure(node(1, "R", [node(2, "   "), node(3, null)]));
      expect(report.anomalies).toEqual([
        expect.objectContaining({ code: AnomalyCode.INVALID_NAME, severity: "error", id: 2, path: "R/<sin nombre>" }),
        expect.objectContaining({ code: AnomalyCode.INVALID_NAME, severity: "error", id: 3, path: "R/<sin nombre>" }),
      ]);
      expect(report.activeLeafPaths).toEqual([]);
    });

    it("nombre con espacios extra se normaliza con un warning y sigue siendo válido", () => {
      const report = analyzeStructure(node(1, "  Electrónica ", [node(2, "Tele   visores ")]));
      expect(report.activeLeafPaths).toEqual(["Electrónica/Tele visores"]);
      expect(report.anomalies.every((a) => a.code === AnomalyCode.INVALID_NAME && a.severity === "warning")).toBe(true);
      expect(report.anomalies).toHaveLength(2);
    });

    it("active no booleano se trata como inactivo y se reporta", () => {
      const report = analyzeStructure(node(1, "R", [node(2, "A", [], "true")]));
      expect(codes(report.anomalies)).toEqual([AnomalyCode.INVALID_ACTIVE]);
      expect(report.activeLeafPaths).toEqual([]);
      expect(report.inactiveNodes).toBe(1);
    });

    it("subcategories faltante → hoja con warning; inválido → error y no se considera hoja", () => {
      const report = analyzeStructure(
        node(1, "R", [{ id: 2, name: "SinSubs", active: true }, node(3, "Roto", "nope"), node(4, "Nulo", null)]),
      );
      expect(report.activeLeafPaths).toEqual(["R/SinSubs"]);
      expect(report.anomalies.map((a) => [a.code, a.severity, a.id])).toEqual([
        [AnomalyCode.INVALID_SUBCATEGORIES, "warning", 2],
        [AnomalyCode.INVALID_SUBCATEGORIES, "error", 3],
        [AnomalyCode.INVALID_SUBCATEGORIES, "error", 4],
      ]);
      expect(report.totalValidNodes).toBe(4);
    });

    it("acumula varias anomalías de un mismo nodo", () => {
      const report = analyzeStructure(node(1, "R", [{ id: "x", name: "", active: 1, subcategories: {} }]));
      expect(codes(report.anomalies)).toEqual([
        AnomalyCode.INVALID_ID,
        AnomalyCode.INVALID_NAME,
        AnomalyCode.INVALID_ACTIVE,
        AnomalyCode.INVALID_SUBCATEGORIES,
      ]);
    });
  });

  describe("duplicados y ciclos", () => {
    it("id duplicado: el segundo se reporta con el path del primero y no cuenta como válido", () => {
      const report = analyzeStructure(node(1, "R", [node(2, "A"), node(2, "B")]));
      expect(report.anomalies).toEqual([
        {
          code: AnomalyCode.DUPLICATE_ID,
          severity: "error",
          id: 2,
          path: "R/B",
          detail: 'id 2 ya usado en "R/A"',
        },
      ]);
      expect(report.totalValidNodes).toBe(2);
      expect(report.activeLeafPaths).toEqual(["R/A"]);
    });

    it("detecta un ciclo (un nodo que se contiene a sí mismo) sin entrar en loop", () => {
      const a = node(2, "A", []);
      (a.subcategories as unknown[]).push(a);
      const report = analyzeStructure(node(1, "R", [a]));
      expect(report.anomalies).toEqual([
        expect.objectContaining({ code: AnomalyCode.CYCLE_DETECTED, id: 2, path: "R/A/A" }),
      ]);
      expect(report.totalValidNodes).toBe(2);
    });

    it("detecta un ciclo indirecto hacia la raíz", () => {
      const root = node(1, "R", []);
      const child = node(2, "A", [root]);
      (root.subcategories as unknown[]).push(child);
      const report = analyzeStructure(root);
      expect(codes(report.anomalies)).toEqual([AnomalyCode.CYCLE_DETECTED]);
      expect(report.anomalies[0]!.path).toBe("R/A/R");
    });

    it("distingue un objeto reutilizado en dos ramas (no es ciclo)", () => {
      const shared = node(9, "Compartido");
      const report = analyzeStructure(node(1, "R", [node(2, "A", [shared]), node(3, "B", [shared])]));
      expect(report.anomalies).toEqual([
        expect.objectContaining({ code: AnomalyCode.SHARED_REFERENCE, id: 9, path: "R/B/Compartido" }),
      ]);
      expect(report.activeLeafPaths).toEqual(["R/A/Compartido"]);
    });
  });

  describe("volumen", () => {
    it("no desborda el stack con 100 000 niveles", () => {
      const depth = 100_000;
      let chain: Raw = node(depth + 1, `n${depth}`);
      for (let i = depth - 1; i >= 0; i--) chain = node(i + 1, `n${i}`, [chain]);
      const report = analyzeStructure(chain);
      expect(report).toMatchObject({ totalValidNodes: depth + 1, maxDepth: depth, anomalyCount: 0 });
    });

    it("trunca la lista de anomalías pero informa el total", () => {
      const report = analyzeStructure(node(1, "R", Array(50).fill(null)), { maxAnomalies: 10 });
      expect(report.anomalies).toHaveLength(10);
      expect(report).toMatchObject({ anomalyCount: 50, errorCount: 50, anomaliesTruncated: true });
    });

    it("errorCount no cuenta warnings", () => {
      const report = analyzeStructure(node(1, " R ", [null]));
      expect(report).toMatchObject({ anomalyCount: 2, errorCount: 1 });
    });
  });
});
