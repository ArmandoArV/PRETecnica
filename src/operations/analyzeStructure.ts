import { AnomalyCode, type Anomaly, type Severity } from "../domain/anomaly.js";
import {
  extendPath,
  joinPath,
  sortPaths,
  toSegments,
  type PathNode,
  type PathSegments,
} from "../domain/paths.js";
import { inspectNode } from "../validation/inspectNode.js";

export interface AnalysisReport {
  readonly activeLeafPaths: string[];
  readonly totalValidNodes: number;
  readonly activeNodes: number;
  readonly inactiveNodes: number;
  /** Profundidad máxima entre nodos válidos (raíz = 0); `null` si no hay ninguno. */
  readonly maxDepth: number | null;
  readonly anomalies: Anomaly[];
  /** Total detectado, aunque `anomalies` se haya truncado. */
  readonly anomalyCount: number;
  /** Anomalías con severidad `error` (también exacto aunque se trunque la lista). */
  readonly errorCount: number;
  readonly anomaliesTruncated: boolean;
}

export interface AnalyzeOptions {
  /** Tope de anomalías guardadas, para no devolver un reporte gigante. Default 1000. */
  readonly maxAnomalies?: number;
}

const UNNAMED_SEGMENT = "<sin nombre>";

type Frame =
  | {
      readonly type: "enter";
      readonly raw: unknown;
      readonly index: number | null;
      readonly parentPath: PathNode | null;
      readonly depth: number;
      readonly chainActive: boolean;
      readonly chainValid: boolean;
    }
  | { readonly type: "exit"; readonly ref: object };

class AnomalyCollector {
  readonly items: Anomaly[] = [];
  count = 0;
  errorCount = 0;

  constructor(private readonly limit: number) {}

  add(code: AnomalyCode, severity: Severity, id: number | null, path: PathNode | null, detail: string): void {
    this.count++;
    if (severity === "error") this.errorCount++;
    if (this.items.length >= this.limit) return;
    // el path se materializa sólo si la anomalía se guarda
    this.items.push({ code, severity, id, path: path ? joinPath(toSegments(path)) : null, detail });
  }
}

/**
 * Fase 3 — Analiza una estructura no confiable y devuelve un reporte.
 *
 * Nunca lanza por datos inválidos: todo problema se reporta como anomalía y el
 * recorrido sigue con el resto del árbol.
 */
export function analyzeStructure(input: unknown, options: AnalyzeOptions = {}): AnalysisReport {
  const anomalies = new AnomalyCollector(options.maxAnomalies ?? 1000);
  const leaves: PathSegments[] = [];
  const firstPathById = new Map<number, PathNode>();
  const visited = new Set<object>();
  const onPath = new Set<object>();

  let totalValidNodes = 0;
  let activeNodes = 0;
  let inactiveNodes = 0;
  let maxDepth: number | null = null;

  const stack: Frame[] = [
    { type: "enter", raw: input, index: null, parentPath: null, depth: 0, chainActive: true, chainValid: true },
  ];

  while (stack.length > 0) {
    const frame = stack.pop()!;
    if (frame.type === "exit") {
      onPath.delete(frame.ref);
      continue;
    }

    const { parentPath, depth, index } = frame;
    const where = index === null ? "la raíz" : `subcategories[${index}]`;
    const inspection = inspectNode(frame.raw);

    if (inspection.kind === "missing") {
      anomalies.add(AnomalyCode.NULL_CHILD, "error", null, parentPath, `${where} es ${String(inspection.value)}`);
      continue;
    }
    if (inspection.kind === "not-object") {
      anomalies.add(AnomalyCode.INVALID_NODE, "error", null, parentPath, `${where} no es un objeto (${inspection.type})`);
      continue;
    }

    const { ref, id, name, active, children, childrenKnown, issues } = inspection;
    const path = extendPath(parentPath, name ?? UNNAMED_SEGMENT);

    if (onPath.has(ref)) {
      anomalies.add(AnomalyCode.CYCLE_DETECTED, "error", id, path, `${where} referencia a un ancestro; no se vuelve a recorrer`);
      continue;
    }
    if (visited.has(ref)) {
      anomalies.add(AnomalyCode.SHARED_REFERENCE, "error", id, path, `${where} reutiliza un objeto ya recorrido en otra rama; se ignora`);
      continue;
    }
    visited.add(ref);

    for (const issue of issues) anomalies.add(issue.code, issue.severity, id, path, issue.detail);

    let valid = id !== null && name !== null;
    if (id !== null) {
      const first = firstPathById.get(id);
      if (first) {
        valid = false;
        anomalies.add(AnomalyCode.DUPLICATE_ID, "error", id, path, `id ${id} ya usado en "${joinPath(toSegments(first))}"`);
      } else {
        firstPathById.set(id, path);
      }
    }

    if (valid) {
      totalValidNodes++;
      if (active) activeNodes++;
      else inactiveNodes++;
      if (maxDepth === null || depth > maxDepth) maxDepth = depth;
    }

    const chainActive = frame.chainActive && active;
    const chainValid = frame.chainValid && valid;
    if (chainActive && chainValid && childrenKnown && children.length === 0) {
      leaves.push(toSegments(path));
    }

    onPath.add(ref);
    stack.push({ type: "exit", ref });
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push({ type: "enter", raw: children[i], index: i, parentPath: path, depth: depth + 1, chainActive, chainValid });
    }
  }

  return {
    activeLeafPaths: sortPaths(leaves),
    totalValidNodes,
    activeNodes,
    inactiveNodes,
    maxDepth,
    anomalies: anomalies.items,
    anomalyCount: anomalies.count,
    errorCount: anomalies.errorCount,
    anomaliesTruncated: anomalies.count > anomalies.items.length,
  };
}
