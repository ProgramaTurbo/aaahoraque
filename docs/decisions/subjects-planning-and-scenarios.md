# Próximo semestre y Mis escenarios

## Auditoría y punto de partida

El worktree de planificación parte de `00a41e4`, versión aprobada del Observatorio. El directorio original seguía en la rama del intento anterior con cambios locales y datos de trabajo. Ambos checkouts preexistentes y el parche del intento anterior quedan disponibles.

El planificador ya guardaba un borrador por cuenta y plan, con periodo, objetivo, asignaturas y control de versión. Indicaba créditos y advertencias en los elementos elegidos. El selector buscaba por nombre o código, pero no mostraba el coste de añadir asignaturas. Mis escenarios permitía editar, guardar, borrar, comparar, recuperar el borrador y ajustar prioridades. El listado y el editor empujaban la comparación debajo del primer pliegue. Los gráficos repartían indicadores relacionados y calculaban horas con el recuento general de observaciones. Las capturas renderizan ambas pantallas con un fixture identificado. La portada antes del cambio se capturó en la ruta real.

Las lecturas privadas filtran por usuario y plan. Guardar y borrar exigen una sesión verificada, y las mutaciones existentes filtran también por tipo, identificador y versión. El esquema ya incluye fecha de modificación y preferencias por escenario. No hay campos de descripción o disponibilidad en horas. El catálogo no documenta horarios, grupos ni calendarios de exámenes para este flujo. Los históricos y guías enriquecidos están limitados al plan 716 cuando los esquemas opcionales están accesibles.

## Diseño

```text
Próximo semestre · Plan | periodo | objetivo | horas disponibles | estado | guardar
Créditos hacia el objetivo · carga y margen por semestre · cobertura
[ Borrador | Catálogo | Todos ] [Buscar] [Filtros]
Tabla de asignaturas y acción marginal             | Carga acumulada y diagnóstico
ECTS · periodo · dificultad · h/sem · estado       | Ficha y grupos por periodo

Mis escenarios · Plan | nuevo | copia del borrador | biblioteca
Escenarios guardados con selector de comparación | edición bajo demanda
Referencia · horizonte común · sensibilidad       | puntos de compromisos
Matriz de criterios por escenario y diferencias   | inspección del punto activo
Composición y créditos compartidos · cobertura documental · prioridades
Dominancia con direcciones explícitas y explicación por criterio
```

La composición usa superficies, densidad, controles, foco, tablas y marcas del Observatorio. Próximo semestre muestra el efecto marginal al lado de cada acción. Mis escenarios abre en la comparación cuando ya hay alternativas guardadas y separa edición y análisis. Pulsar sobre un punto fija la inspección. React conserva la selección del Observatorio mientras se planifica.

## Referencias

- Las vistas y filtros de Linear y Notion inspiraron la biblioteca compacta y el catálogo con columnas alineadas. [Linear Display options](https://linear.app/docs/display-options), [Linear Board layout](https://linear.app/docs/board-layout), [Notion Tables](https://www.notion.com/help/tables).
- La carga de Asana y Float inspiró un límite explícito de capacidad y segmentos proporcionales por asignatura. Motion sirvió como referencia de continuidad entre selección y planificación. [Asana Workload](https://asana.com/features/resource-management/workload), [Float Capacity planning](https://support.float.com/en/articles/13847946-capacity-planning-and-resource-scheduling), [Motion Task Manager](https://www.usemotion.com/features/ai-task-manager).
- La comparación coordinada de Tableau, las escalas comunes de Carbon y la interacción directa de puntos de Observable y Highcharts informaron la matriz, la dispersión y su equivalencia con teclado. [Tableau](https://help.tableau.com/current/pro/desktop/en-gb/dashboards_best_practices.htm), [Carbon](https://www.carbondesignsystem.com/building-blocks/data-visualization/simple-charts), [Observable dot mark](https://observablehq.com/plot/marks/dot), [Highcharts Accessibility](https://www.highcharts.com/accessibility/).
- Las alternativas guardadas y las entradas que se pueden variar durante el análisis vienen de herramientas de escenarios y matrices multicriterio. [Excel Scenarios](https://support.microsoft.com/en-us/excel/switch-between-various-sets-of-values-by-using-scenarios), [MCDA](https://analysisfunction.civilservice.gov.uk/policy-store/an-introductory-guide-to-mcda/).

## Indicadores y persistencia

| Indicador | Cálculo y límites |
|---|---|
| Créditos y composición | ECTS del catálogo sumados una vez por asignatura. La diferencia se calcula en unidades originales. Las agrupaciones usan curso, periodo, tipo y mención documentados. |
| Carga semanal | Suma de las medias por asignatura `horas / n de registros con horas` del semestre. Una anual se incluye en ambos por separado. Un periodo desconocido queda fuera de las sumas semanales y bloquea el cálculo de margen. Si alguna asignatura incluida carece de horas, se indica subtotal parcial. Una medición de cero permanece visible. |
| Sensibilidad | Objetivo de ECTS y horas semanales editables para el análisis. Margen = horas declaradas menos la carga del semestre con cobertura completa. La disponibilidad es una entrada de sesión. El objetivo del borrador y el de cada alternativa se guardan mediante el flujo existente. |
| Rendimiento oficial | Suma de aprobados o ausentes dividida entre registros oficiales totales de las asignaturas con cobertura, incluidos los no presentados. El último curso oficial del catálogo se utiliza en «Vista general». El desglose enlaza sus fuentes. |
| Experiencia y rendimiento simulado | Medias ponderadas por número de respuestas válidas, con denominador por indicador. La tasa simulada reúne los recuentos de aprobados y registros totales. «Vista general» combina únicamente los cursos de la misma fuente simulada. Son estadísticas de la muestra. Una persona puede aparecer en varias asignaturas. |
| Cobertura de guías | Reutiliza las categorías documentales del Observatorio. La proporción es temarios que citan la categoría sobre temarios disponibles. Las tecnologías se cuentan por menciones distintas. Las preferencias metodológicas del perfil se relacionan con coincidencias en evaluación y actividades. El método describe citas textuales. |
| Composición y referencia | La pertenencia se compara por UUID. La intersección, incorporaciones y retiradas se recalculan con el horizonte y el curso visibles. Las barras divergentes usan una escala común por fila, centrada en cero. |
| Dominancia | Requiere dos criterios explícitos con dirección definida. Las alternativas con coberturas insuficientes para ese conjunto quedan fuera. Cuando importa acercarse a un objetivo, se minimiza la distancia absoluta al objetivo de créditos. Los argumentos muestran los valores originales. |

La copia de un escenario tiene un identificador nuevo al guardarse. Cargarlo en el borrador copia su selección, periodo y objetivo. Los valores de sensibilidad son independientes de los escenarios guardados. La fecha reutiliza `updated_at` y la devuelven las acciones de guardado para actualizar la interfaz inmediatamente. El servidor conserva los controles de usuario, plan, tipo y versión. El esquema actual carece de un campo para una descripción separada del nombre.

## Ejecución y restauración

Dentro del worktree de planificación, con Node 24 o superior y con el túnel disponible y el entorno de `apps/web` configurado:

```bash
pnpm install --frozen-lockfile
pnpm --filter web dev -p 3001
```

Con el puerto 3001 ocupado, arranca en otro puerto y ajusta el origen local de autenticación. Por ejemplo, `BETTER_AUTH_URL=http://localhost:3123 pnpm --filter web dev -p 3123`. Las rutas de trabajo son `/subjects/decision?tab=semestre` y `/subjects/decision?tab=escenarios`.

```bash
pnpm --filter web exec tsc --noEmit
pnpm --filter web exec eslint src/features/subjects/semester src/features/subjects/decision-workspace.tsx src/features/subjects/student-observatory.tsx src/features/subjects/observatory/planning.tsx src/features/subjects/observatory/ui.tsx src/lib/subjects/guide-signals.ts src/lib/subjects/semester-analysis.ts src/app/subjects/page.tsx src/app/subjects/decision/page.tsx src/app/subjects/decision/actions.ts
node --test apps/web/src/lib/subjects/semester-analysis.test.mjs apps/web/src/lib/subjects/observatory-visual-model.test.mjs
pnpm --filter web build
```

Para restaurar el estado anterior, abre el worktree de `feature/subjects-observatory-professional`, commit `00a41e4`. La nueva rama y el worktree original de desarrollo se pueden mantener abiertos en paralelo. Se reutilizan las dependencias del lockfile. Las herramientas de captura y análisis de accesibilidad se ejecutaron fuera del repositorio.

## Comprobaciones y alcance de la evidencia

- Chromium ejecutó los dos espacios en 1920 × 1080, 1440 × 900, 1280 × 800, 768 × 1024 y 390 × 844, en claro y oscuro. A 1440 × 900 la tabla de Próximo semestre comienza en y=638 y la matriz de Mis escenarios en y=576. En pantallas estrechas, la tabla puede desplazarse dentro de su contenedor. Ocho ejecuciones de axe para las reglas WCAG configuradas, en escritorio y móvil, terminaron sin hallazgos.
- Las pruebas funcionales cubrieron borrador vacío, cambios consecutivos, ambos semestres, objetivos alcanzados y excedidos, ceros, datos ausentes, altas y bajas, guardado y recarga, duplicación, edición, renombrado, cancelación y confirmación de borrado y recuperación. Se compararon 2, 3, 4 y 12 escenarios con teclado, toque, cambio de referencia, sensibilidad, puntos coincidentes y dominancia. Se verificaron la vuelta a la ficha del Observatorio y la exportación CSV. Las pruebas de navegador terminaron con la consola limpia.
- Las acciones de producción se ejecutaron con dos identidades y un repositorio de prueba en memoria. Se comprobaron las condiciones SQL reales de Drizzle para lectura aislada, mutación cruzada rechazada, invitado rechazado, versión desfasada y mutación del titular. El guardado del recorrido de Chromium emplea un almacén temporal y datos sintéticos identificados.
- La portada real de Asignaturas ya carece del enlace a la demo. Se comprobó que `/subjects/demo` sigue respondiendo HTTP 200 y conserva el estado de datos no disponibles en este entorno. La vista privada redirigió a autenticación sin sesión.
- TypeScript, la compilación, lint de los archivos afectados y 12 pruebas unitarias, incluidas seis de regresión del Observatorio, pasaron. El lint global recoge 11 errores previos en la demo, el expediente y las preferencias, y 3 avisos previos en Erasmus.
- Queda pendiente la comprobación completa con una sesión autenticada contra PostgreSQL y la lectura manual con lector de pantalla. El análisis del árbol de accesibilidad y la navegación por teclado se verificaron en Chromium.
