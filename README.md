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
  domain/          modelo y utilidades puras (tipos, anomalías, paths, recorrido)
  validation/      validación de un nodo crudo (Fase 3)
  domain/errors.ts errores de negocio tipados (Fase 4)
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
| 3    | `analyzeStructure`   | ✅     | `tests/phase3.analyzeStructure.test.ts`   |
| 4    | `moveCategory`       | ✅     | `tests/phase4.moveCategory.test.ts`       |

**Última fase estable: Fase 4.**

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

### Fase 3 — `analyzeStructure(input: unknown, options?): AnalysisReport`

Recibe datos **no confiables** (`unknown`) y nunca lanza por datos inválidos: cada
problema se reporta como anomalía y el recorrido sigue con el resto del árbol.

```ts
{
  activeLeafPaths: string[];   // como la Fase 1, sólo con caminos 100 % válidos
  totalValidNodes: number;
  activeNodes: number;         // por su propio flag `active` (activeNodes + inactiveNodes = totalValidNodes)
  inactiveNodes: number;
  maxDepth: number | null;     // raíz = 0; null si no hubo ningún nodo válido
  anomalies: Anomaly[];        // { code, severity, id, path, detail }
  anomalyCount: number;        // total real, aunque `anomalies` se trunque
  errorCount: number;          // cuántas de ellas son `error` (lo usa la Fase 4)
  anomaliesTruncated: boolean;
}
```

**Qué es un nodo válido:** un objeto con `id` entero positivo, `name` no vacío y un
`id` que no se haya visto antes. Sólo los nodos válidos entran en los conteos y en `maxDepth`.

| Código                  | Severidad      | Cuándo                                         | Qué se hace                                                       |
| ----------------------- | -------------- | ---------------------------------------------- | ----------------------------------------------------------------- |
| `NULL_CHILD`            | error          | hijo `null` / `undefined`                      | se ignora; `path` = path del padre                                |
| `INVALID_NODE`          | error          | hijo que no es objeto (número, string, array)  | se ignora                                                         |
| `INVALID_ID`            | error          | `id` no es entero positivo (sin coerción: `"2"` es inválido) | nodo inválido, **sus hijos sí se recorren**          |
| `INVALID_NAME`          | error          | `name` vacío o no string                        | nodo inválido; en el path aparece `<sin nombre>`                  |
| `INVALID_NAME`          | warning        | espacios extra, o contiene `/`                  | se normaliza (`trim` + colapsar espacios) y sigue siendo válido   |
| `INVALID_ACTIVE`        | error          | `active` no booleano                            | se trata como **inactivo** (criterio conservador)                 |
| `INVALID_SUBCATEGORIES` | warning        | `subcategories` faltante                        | se trata como hoja                                                |
| `INVALID_SUBCATEGORIES` | error          | `subcategories` presente pero no array (incl. `null`) | no se sabe si es hoja → no aporta ruta                      |
| `DUPLICATE_ID`          | error          | `id` ya visto en otro objeto                    | la 2ª aparición es inválida; el detalle indica el path de la 1ª   |
| `CYCLE_DETECTED`        | error          | el objeto es ancestro de sí mismo               | no se vuelve a entrar                                             |
| `SHARED_REFERENCE`      | error          | el mismo objeto aparece en dos ramas (no ciclo) | se recorre sólo la primera vez                                    |

- **Rutas activas:** una hoja aparece sólo si ella y todos sus ancestros son activos
  **y válidos**. Si el camino tiene un nodo inválido, el path no es confiable y se omite.
- **Ciclo vs. referencia compartida:** `visited` (todo objeto ya recorrido) evita
  procesar dos veces; `onPath` (ancestros del nodo actual, se limpia al salir de cada
  subárbol con un frame `exit`) distingue un ciclo real de un objeto reutilizado. Ambos son O(1).
- **Errores vs. warnings:** `error` = el dato se descartó o no se pudo usar;
  `warning` = se normalizó y se siguió usando.
- **Tope de anomalías** (`maxAnomalies`, default 1000): una rama duplicada de un millón
  de nodos no genera un reporte gigante; `anomalyCount` conserva el total.
  El path de una anomalía sólo se arma como string si se guarda.

### Fase 4 — `moveCategory(structure, categoryId, newParentId): Category`

Devuelve un **árbol nuevo** con la categoría (y todo su subárbol) al final de
`subcategories` del nuevo padre. La entrada no se modifica.

Validaciones, en este orden (cada una lanza un `DomainError` con `code` estable):

| Error                           | `code`                        | Cuándo                                                  |
| ------------------------------- | ----------------------------- | ------------------------------------------------------- |
| `InvalidArgumentError`          | `INVALID_ARGUMENT`            | `categoryId` / `newParentId` no son enteros positivos   |
| `InvalidStructureError`         | `INVALID_STRUCTURE`           | la estructura tiene anomalías de severidad `error`      |
| `CategoryNotFoundError`         | `CATEGORY_NOT_FOUND`          | no existe la categoría a mover                          |
| `CannotMoveRootError`           | `CANNOT_MOVE_ROOT`            | la categoría es la raíz                                 |
| `ParentNotFoundError`           | `PARENT_NOT_FOUND`            | no existe el padre destino                              |
| `CannotMoveIntoDescendantError` | `CANNOT_MOVE_INTO_DESCENDANT` | el destino es la propia categoría o un descendiente     |

- **Estructura inválida → se rechaza entera.** Se reutiliza `analyzeStructure`: con
  cualquier anomalía `error` la operación no es segura (con ids duplicados el destino es
  ambiguo; con ciclos no existe una copia finita; escribir sobre datos corruptos los
  propaga). `InvalidStructureError` incluye `errorCount` y las anomalías para diagnosticar.
  Los **warnings no bloquean** (nombres con espacios, `subcategories` faltante); los
  nodos que no se tocan conservan sus datos originales.
- **Inmutabilidad con structural sharing:** sólo se copian los nodos en los caminos
  raíz → padre anterior y raíz → padre nuevo. Todo lo demás, incluido el subárbol
  movido, se comparte por referencia. Los tests mueven sobre un árbol `Object.freeze`
  profundo (cualquier mutación lanzaría) y verifican qué referencias se comparten.
- **Descendiente:** se indexa `id → { node, parent }` y se sube desde el destino hasta la
  raíz; si se pasa por la categoría a mover, el movimiento crearía un ciclo.
- Mover al **mismo padre** es válido y deja la categoría al final (reordenar).
- Mover bajo un padre **inactivo** está permitido: el enunciado no lo prohíbe; la
  categoría quedará fuera de `getActiveLeafPaths` por la regla de ancestros.
- **Errores como clases:** `DomainError` (abstracta) + una subclase por caso. Se puede
  usar `instanceof` o `code`; una capa HTTP mapearía `*_NOT_FOUND` → 404,
  `INVALID_ARGUMENT` → 400 y el resto → 409/422.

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
- **Validación separada del recorrido**: `inspectNode` valida un nodo aislado y devuelve
  una unión discriminada (`missing` / `not-object` / `node`); lo que depende del
  recorrido (duplicados, ciclos) vive en `analyzeStructure`.

## Árboles muy profundos

- Ninguna operación es recursiva: todas usan una pila explícita en el heap, así que la
  profundidad no está limitada por el call stack de V8 (del orden de 10 000 frames con la
  configuración por defecto). Hay tests con 50 000 (Fases 1, 2 y 4) y 100 000 niveles (Fase 3).
- En la Fase 4 el árbol nuevo se construye subiendo por el índice de padres (sin recursión)
  y sólo copia O(d) nodos.
- Los paths se comparten entre hermanos (lista enlazada al padre), evitando el costo O(d²)
  de copiar el camino en cada nodo.
- En la Fase 3 los ciclos no pueden generar loops infinitos (`visited`) y el reporte
  tiene tamaño acotado (`maxAnomalies`).

## Supuestos

- Fases 1 y 2 reciben una estructura válida (según el enunciado); la validación
  defensiva está en la Fase 3.
- El separador de path es `/`.
- Los ids válidos son enteros positivos; no se hace coerción de tipos (`"2"` es inválido).
- Un hijo de un nodo inválido se sigue analizando: perder un subárbol entero por un dato
  malo del padre ocultaría más problemas de los que resuelve.

## Complejidad

| Operación            | Tiempo                 | Espacio  |
| -------------------- | ---------------------- | -------- |
| `getActiveLeafPaths` | O(n + L + k log k · d) | O(n + L) |
| `findCategoryById`   | O(n) peor caso         | O(n)     |
| `analyzeStructure`   | O(n + L + k log k · d) | O(n + L) |
| `moveCategory`       | O(n + d · w)           | O(n)     |

n = nodos, k = hojas activas, d = profundidad, L = suma de largos de los paths devueltos
(en la Fase 3 también los de las anomalías guardadas, acotadas por `maxAnomalies`).
`analyzeStructure` visita cada objeto una sola vez; los `Set`/`Map` de ids y referencias
son O(1) por operación y O(n) en memoria.
`moveCategory`: O(n) para validar e indexar; reconstruir copia los O(d) nodos de los dos
caminos y busca cada hijo entre sus hermanos (w = cantidad máxima de hijos de un nodo).
La validación completa es el costo dominante; si se hicieran muchos movimientos sobre el
mismo árbol, se validaría/indexaría una vez y se reutilizaría el índice.
