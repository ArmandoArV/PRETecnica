import type { Category } from "../../src/domain/category.js";

export const sampleStructure: Category = {
  id: 1,
  name: "Electrónica",
  active: true,
  subcategories: [
    {
      id: 2,
      name: "Computadoras",
      active: true,
      subcategories: [
        { id: 5, name: "Laptops", active: true, subcategories: [] },
        { id: 6, name: "Desktops", active: false, subcategories: [] },
      ],
    },
    { id: 3, name: "Celulares", active: true, subcategories: [] },
    { id: 4, name: "Accesorios", active: true, subcategories: [] },
  ],
};

export function buildDeepChain(depth: number): Category {
  let node: Category = {
    id: depth,
    name: `n${depth}`,
    active: true,
    subcategories: [],
  };
  for (let i = depth - 1; i >= 0; i--) {
    node = { id: i, name: `n${i}`, active: true, subcategories: [node] };
  }
  return node;
}
