import type { Anomaly } from "./anomaly.js";

export const DomainErrorCode = {
  INVALID_ARGUMENT: "INVALID_ARGUMENT",
  INVALID_STRUCTURE: "INVALID_STRUCTURE",
  CATEGORY_NOT_FOUND: "CATEGORY_NOT_FOUND",
  PARENT_NOT_FOUND: "PARENT_NOT_FOUND",
  CANNOT_MOVE_ROOT: "CANNOT_MOVE_ROOT",
  CANNOT_MOVE_INTO_DESCENDANT: "CANNOT_MOVE_INTO_DESCENDANT",
} as const;

export type DomainErrorCode = (typeof DomainErrorCode)[keyof typeof DomainErrorCode];

/**
 * Base de los errores de negocio. `code` es estable para que una capa HTTP pueda
 * mapearlo a un status (p. ej. *_NOT_FOUND → 404, el resto → 409/422).
 */
export abstract class DomainError extends Error {
  abstract readonly code: DomainErrorCode;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class InvalidArgumentError extends DomainError {
  readonly code = DomainErrorCode.INVALID_ARGUMENT;
}

export class InvalidStructureError extends DomainError {
  readonly code = DomainErrorCode.INVALID_STRUCTURE;

  constructor(
    readonly errorCount: number,
    readonly anomalies: readonly Anomaly[],
  ) {
    super(`La estructura tiene ${errorCount} error(es) y no se puede modificar de forma segura`);
  }
}

export class CategoryNotFoundError extends DomainError {
  readonly code = DomainErrorCode.CATEGORY_NOT_FOUND;

  constructor(readonly categoryId: number) {
    super(`No existe la categoría ${categoryId}`);
  }
}

export class ParentNotFoundError extends DomainError {
  readonly code = DomainErrorCode.PARENT_NOT_FOUND;

  constructor(readonly parentId: number) {
    super(`No existe la categoría destino ${parentId}`);
  }
}

export class CannotMoveRootError extends DomainError {
  readonly code = DomainErrorCode.CANNOT_MOVE_ROOT;

  constructor(readonly categoryId: number) {
    super(`La categoría ${categoryId} es la raíz y no se puede mover`);
  }
}

export class CannotMoveIntoDescendantError extends DomainError {
  readonly code = DomainErrorCode.CANNOT_MOVE_INTO_DESCENDANT;

  constructor(
    readonly categoryId: number,
    readonly newParentId: number,
  ) {
    super(
      categoryId === newParentId
        ? `La categoría ${categoryId} no se puede mover debajo de sí misma`
        : `La categoría ${categoryId} no se puede mover debajo de su descendiente ${newParentId}`,
    );
  }
}
