# Category Tree Domain

Capa de dominio en **TypeScript (Node.js)** para analizar, consultar y modificar
estructuras jerárquicas de categorías que llegan desde integraciones externas.

## Ejecución

Requisitos: Node.js ≥ 20.

```bash
npm install
npm test            # tests (Vitest)
npm run typecheck   # chequeo de tipos estricto
npm run build       # compila src/ a dist/
```

## Estructura

```
src/
  domain/          modelo y utilidades puras (tipos, paths, ordenamiento)
  operations/      una operación de negocio por archivo (una por fase)
  index.ts         API pública del módulo
tests/
  fixtures/        estructuras de ejemplo reutilizables
  phaseN.*.test.ts tests agrupados por fase
```

## Fases completadas

| Fase | Operación            | Estado | Tests                                     |
| ---- | -------------------- | ------ | ----------------------------------------- |
| 1    | `getActiveLeafPaths` | ✅     | `tests/phase1.getActiveLeafPaths.test.ts` |
| 2    | `findCategoryById`   | ✅     | `tests/phase2.findCategoryById.test.ts`   |
| 3    | `analyzeStructure`   | ⏳     |                                           |
| 4    | `moveCategory`       | ⏳     |                                           |

### Fase 1 — `getActiveLeafPaths(root): string[]`

Devuelve los paths completos (`"Electrónica/Computadoras/Laptops"`) de las hojas activas.

- Un nodo inactivo poda toda su rama: no se desciende en él.
- Un nodo con subcategorías **no** es hoja aunque todos sus hijos estén inactivos.
- Orden alfabético **por segmento** con `Intl.Collator("es")`: ignora mayúsculas y
  acentos para comparar, y un prefijo va antes que sus extensiones
  (`R/A/z` < `R/A B/x`). Se desempata con comparación binaria para que el orden sea determinista.

### Fase 2 — `findCategoryById(root, id): CategoryLookup | null`

Devuelve `{ node, path, depth, parentId, isLeaf }`.

- **No encontrado → `null`.** Es una consulta: que el id no exista es un resultado
  esperado, no un error. Lanzar se reserva para operaciones que no pueden cumplirse
  (p. ej. mover a un padre inexistente en la Fase 4). Un endpoint HTTP lo traduciría a `404`.
- `depth` arranca en `0` para la raíz; `parentId` de la raíz es `null`.
- `node` es la **referencia original** (no una copia); el tipo es `readonly`.
- Busca también en nodos inactivos: la búsqueda no filtra por estado.
- Con ids duplicados devuelve el primero en preorden (izquierda a derecha).
  La detección de duplicados como anomalía corresponde a la Fase 3.
- Corta el recorrido apenas encuentra el nodo.

## Decisiones principales

- **Recorrido separado de las reglas de negocio**: `src/domain/traversal.ts` expone
  `walkTree(root, visit)`, un DFS iterativo en preorden. El visitor decide qué hacer
  con cada nodo devolviendo `"continue"`, `"skip"` (no descender, lo usa la poda de la Fase 1)
  o `"stop"` (cortar, lo usa la búsqueda de la Fase 2).
- **Recorrido iterativo con pila explícita** desde la Fase 1: un árbol de 50 000 niveles
  no desborda el call stack (hay un test para eso).
- **Paths persistentes (lista enlazada al padre)**: extender un path es O(1) y sólo se
  materializa al llegar a una hoja. Copiar el array en cada nodo costaba O(d²) en
  árboles degenerados (el test de 50 000 niveles bajó de ~2.6 s a ~10 ms).
- **Tipos `readonly`** en el modelo: las operaciones no mutan la entrada.

## Supuestos

- Fases 1 y 2 reciben una estructura válida (según el enunciado); la validación
  defensiva llega en la Fase 3.
- El separador de path es `/`.

## Complejidad

| Operación            | Tiempo                 | Espacio  |
| -------------------- | ---------------------- | -------- |
| `getActiveLeafPaths` | O(n + L + k log k · d) | O(n + L) |
| `findCategoryById`   | O(n) peor caso         | O(n)     |

n = nodos, k = hojas activas, d = profundidad, L = suma de largos de los paths devueltos.
