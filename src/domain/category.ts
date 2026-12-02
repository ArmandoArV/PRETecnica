export interface Category {
  readonly id: number;
  readonly name: string;
  readonly active: boolean;
  readonly subcategories: readonly Category[];
}

export const PATH_SEPARATOR = "/";
