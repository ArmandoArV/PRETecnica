export type { Category } from "./domain/category.js";
export { AnomalyCode, type Anomaly, type Severity } from "./domain/anomaly.js";
export { getActiveLeafPaths } from "./operations/getActiveLeafPaths.js";
export { findCategoryById, type CategoryLookup } from "./operations/findCategoryById.js";
export {
  analyzeStructure,
  type AnalysisReport,
  type AnalyzeOptions,
} from "./operations/analyzeStructure.js";
