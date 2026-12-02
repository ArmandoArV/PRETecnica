export const AnomalyCode = {
  INVALID_NODE: "INVALID_NODE",
  NULL_CHILD: "NULL_CHILD",
  INVALID_ID: "INVALID_ID",
  DUPLICATE_ID: "DUPLICATE_ID",
  INVALID_NAME: "INVALID_NAME",
  INVALID_ACTIVE: "INVALID_ACTIVE",
  INVALID_SUBCATEGORIES: "INVALID_SUBCATEGORIES",
  CYCLE_DETECTED: "CYCLE_DETECTED",
  SHARED_REFERENCE: "SHARED_REFERENCE",
} as const;

export type AnomalyCode = (typeof AnomalyCode)[keyof typeof AnomalyCode];

export type Severity = "error" | "warning";

export interface Anomaly {
  readonly code: AnomalyCode;
  readonly severity: Severity;
  readonly id: number | null;
  readonly path: string | null;
  readonly detail: string;
}
