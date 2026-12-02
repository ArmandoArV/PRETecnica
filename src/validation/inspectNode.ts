import { PATH_SEPARATOR } from "../domain/category.js";
import { AnomalyCode, type Severity } from "../domain/anomaly.js";

export interface NodeIssue {
  readonly code: AnomalyCode;
  readonly severity: Severity;
  readonly detail: string;
}

export type Inspection =
  | { readonly kind: "missing"; readonly value: null | undefined }
  | { readonly kind: "not-object"; readonly type: string }
  | {
      readonly kind: "node";
      readonly ref: object;
      readonly id: number | null;
      readonly name: string | null;
      readonly active: boolean;
      readonly children: readonly unknown[];
      /** false si `subcategories` era inválido: no sabemos si el nodo es hoja. */
      readonly childrenKnown: boolean;
      readonly issues: readonly NodeIssue[];
    };

const describe = (value: unknown): string =>
  value === null ? "null" : Array.isArray(value) ? "array" : typeof value;

/**
 * Valida un único nodo crudo sin mirar a sus hijos ni al resto del árbol.
 * Duplicados y ciclos dependen del recorrido y se detectan en `analyzeStructure`.
 */
export function inspectNode(raw: unknown): Inspection {
  if (raw === null || raw === undefined) return { kind: "missing", value: raw };
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return { kind: "not-object", type: describe(raw) };
  }

  const record = raw as Record<string, unknown>;
  const issues: NodeIssue[] = [];

  const id = parseId(record.id, issues);
  const name = parseName(record.name, issues);
  const active = parseActive(record.active, issues);
  const { children, childrenKnown } = parseSubcategories(record.subcategories, issues);

  return { kind: "node", ref: raw, id, name, active, children, childrenKnown, issues };
}

function parseId(value: unknown, issues: NodeIssue[]): number | null {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return value;
  issues.push({
    code: AnomalyCode.INVALID_ID,
    severity: "error",
    detail: `id debe ser un entero positivo, se recibió ${JSON.stringify(value) ?? "undefined"}`,
  });
  return null;
}

function parseName(value: unknown, issues: NodeIssue[]): string | null {
  if (typeof value !== "string") {
    issues.push({
      code: AnomalyCode.INVALID_NAME,
      severity: "error",
      detail: `name debe ser string, se recibió ${describe(value)}`,
    });
    return null;
  }

  const normalized = value.trim().replace(/\s+/g, " ");
  if (normalized.length === 0) {
    issues.push({ code: AnomalyCode.INVALID_NAME, severity: "error", detail: "name vacío" });
    return null;
  }
  if (normalized !== value) {
    issues.push({
      code: AnomalyCode.INVALID_NAME,
      severity: "warning",
      detail: `espacios extra normalizados: ${JSON.stringify(value)} → ${JSON.stringify(normalized)}`,
    });
  }
  if (normalized.includes(PATH_SEPARATOR)) {
    issues.push({
      code: AnomalyCode.INVALID_NAME,
      severity: "warning",
      detail: `name contiene el separador "${PATH_SEPARATOR}"; el path resultante es ambiguo`,
    });
  }
  return normalized;
}

function parseActive(value: unknown, issues: NodeIssue[]): boolean {
  if (typeof value === "boolean") return value;
  issues.push({
    code: AnomalyCode.INVALID_ACTIVE,
    severity: "error",
    detail: `active debe ser boolean, se recibió ${describe(value)}; se trata como inactivo`,
  });
  return false;
}

function parseSubcategories(
  value: unknown,
  issues: NodeIssue[],
): { children: readonly unknown[]; childrenKnown: boolean } {
  if (Array.isArray(value)) return { children: value, childrenKnown: true };
  if (value === undefined) {
    issues.push({
      code: AnomalyCode.INVALID_SUBCATEGORIES,
      severity: "warning",
      detail: "subcategories faltante; se trata como hoja",
    });
    return { children: [], childrenKnown: true };
  }
  issues.push({
    code: AnomalyCode.INVALID_SUBCATEGORIES,
    severity: "error",
    detail: `subcategories debe ser array, se recibió ${describe(value)}`,
  });
  return { children: [], childrenKnown: false };
}
