export type { Category } from "./domain/category.js";
export { AnomalyCode, type Anomaly, type Severity } from "./domain/anomaly.js";
export {
  DomainError,
  DomainErrorCode,
  InvalidArgumentError,
  InvalidStructureError,
  CategoryNotFoundError,
  ParentNotFoundError,
  CannotMoveRootError,
  CannotMoveIntoDescendantError,
} from "./domain/errors.js";
export { getActiveLeafPaths } from "./operations/getActiveLeafPaths.js";
export { findCategoryById, type CategoryLookup } from "./operations/findCategoryById.js";
export {
  analyzeStructure,
  type AnalysisReport,
  type AnalyzeOptions,
} from "./operations/analyzeStructure.js";
export { moveCategory } from "./operations/moveCategory.js";
