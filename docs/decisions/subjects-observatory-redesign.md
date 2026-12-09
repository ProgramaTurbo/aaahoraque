# Observatorio de Asignaturas

## Auditoría inicial

La rama `feature/subjects-observatory-redesign` partía de `40a29a2`, también referenciado por `main` y `backup/observatorio-antes-rediseno-20261209`. Contenía modificaciones sin confirmar en el observatorio, además de cambios ajenos al módulo. La rama nueva parte del backup estable. El árbol original conserva su estado y el intento tiene una copia en parche, comprobada con `git apply --check`.

La ruta de decisión carga catálogo, expediente, preferencias, lista corta, planes guardados, favoritos y evidencia en el servidor. El cliente conserva el borrador y los escenarios en `DecisionWorkspace`. El observatorio anterior ocupa primero un encabezado alto, cuatro KPI y un catálogo con ficha permanente. En Chromium (1440 × 900, cuatro alternativas), el encabezado de indicadores empieza en y=1487. Resultados separa tasas y distribuciones en bloques, Experiencias obliga a cruzar estrellas y anillos, Formación repite extractos completos y Relaciones coloca hasta tres diagramas además de la red. La demo y el comparador de escenarios reutilizan utilidades de gráficos. Se conservan sus representaciones y entradas.

Las capturas de auditoría renderizan los componentes del intento anterior con un fixture identificado. La ruta privada real devuelve una redirección al inicio de sesión para un navegador sin sesión verificada.

## Referencias consultadas

- Densidad y filtros al alcance del análisis. La barra reduce el contexto a plan, selección, filtros y periodo. [Linear Insights](https://linear.app/insights), [Linear Dashboards](https://linear.app/docs/dashboards), [Vercel Analytics](https://vercel.com/docs/analytics), [Stripe Dashboard](https://docs.stripe.com/dashboard/basics).
- Una preocupación por vista y coordinación entre marcas y detalles. [Tableau Dashboards](https://help.tableau.com/current/pro/desktop/en-gb/dashboards_best_practices.htm), [Tableau Visual Best Practices](https://help.tableau.com/current/blueprint/en-us/bp_visual_best_practices.htm), [Datadog](https://docs.datadoghq.com/dashboards/), [Grafana](https://grafana.com/docs/grafana/latest/visualizations/dashboards/).
- Barras con origen común, leyendas únicas y matrices con encabezados legibles. [Carbon Overview](https://www.carbondesignsystem.com/building-blocks/data-visualization/overview), [Carbon Simple Charts](https://www.carbondesignsystem.com/building-blocks/data-visualization/simple-charts), [Carbon Legends](https://www.carbondesignsystem.com/building-blocks/data-visualization/legends), [NN/g Comparison Tables](https://www.nngroup.com/articles/comparison-tables/), [Tremor Bar Chart](https://www.tremor.so/docs/visualizations/bar-chart).
- Series breves con ejes comunes, capas de foco, y valores explícitos sobre una escala cromática. [Observable Examples](https://observablehq.com/@observablehq/-/collection/plot-examples), [Observable Plot](https://observablehq.github.io/plot/), [ECharts Visual Map](https://echarts.apache.org/handbook/en/concepts/visual-map/), [Information is Beautiful](https://informationisbeautiful.net/visualizations/).
- La dispersión utiliza marcas enfocables, tablas de valores y una inspección persistente independiente del puntero. La red prioriza aristas directas y un modo de pertenencia tabular para selecciones amplias. [Highcharts Demos](https://www.highcharts.com/demo/), [Highcharts Accessibility](https://www.highcharts.com/accessibility/), [shadcn/ui Charts](https://ui.shadcn.com/docs/components/base/chart).
- Planificación por periodo y estado. [UC Berkeley CalCentral](https://www.registrar.berkeley.edu/enrollment/how-to-enroll-in-classes/).
- Tabla de desempeño con unidades originales y preferencias visibles como contexto. Se consultó la galería de Figma como referencia de composición, y la documentación de Hudl Statsbomb para la lectura simultánea de perfiles con métricas alineadas. [MCDA](https://analysisfunction.civilservice.gov.uk/policy-store/an-introductory-guide-to-mcda/), [Galería Figma](https://www.figma.com/templates/dashboard-designs/), [Hudl Statsbomb](https://www.hudl.com/products/statsbomb), [TradingView](https://www.tradingview.com/heatmap/stock/).

## Wireframes

Una cabecera de contexto precede las seis vistas. En escritorio se mantiene visible durante el desplazamiento. En móvil la navegación cabe en una banda desplazable y cada matriz tiene desplazamiento interno. La primera columna identifica la asignatura por nombre y código. Los botones de asignatura sincronizan el foco entre vistas. La pulsación fija la inspección y la selección global se edita en el catálogo.

```text
Plan | selección, ECTS | catálogo y filtros | escenario
Resultados · Experiencias · Esfuerzo · Organización · Formación · Relaciones

Resultados    [aprobados · suspensos · NP · distribución · tendencia] [periodo/fuente]
              [calificaciones simuladas · media ± σ · tendencia]
Experiencias  [satisfacción · volvería · n · evolución]                [muestra/fuente]
              [motivos: volumen/composición] [satisfacción por interés]
Esfuerzo      [horas · dificultad · nota · metodologías]              [carga por semestre]
              [extractos de evaluación y actividades para la asignatura inspeccionada]
Organización  [ECTS superados · objetivo y diferencia del borrador]
              [asignatura · curso · semestre · tipo · estado · oferta · acción] [periodos]
Formación     [asignatura × tema/tecnología]                           [evidencia de guía]
              [cobertura documental de selección/grupos]
Relaciones    [asignatura · nota · dificultad · horas · satisfacción] [dispersión]
              [red de menciones / matriz de pertenencia]
              [matriz de Jaccard + evidencia de dos guías]
```

## Indicadores y preguntas de decisión

En los históricos se compara por asignatura y curso académico. «Vista general» elige el último curso oficial disponible para la selección. Las métricas simuladas se agregan sobre todos sus cursos y se muestran únicamente cuando se activa la muestra. Las series mantienen el calendario y la escala comunes, incluidos los huecos. Una raya indica falta de observaciones comparables. Los valores cero válidos se muestran como tales.

| Apartado e indicador | Cálculo, unidad y escala | Dimensiones, procedencia y muestra | Representación anterior → actual y uso |
|---|---|---|---|
| Resultados · aprobados, suspensos y no presentados | Recuento de cada grupo ÷ total publicado, ×100. Aprobados incluye notas desde 5 y el total incluye no presentados. | Asignatura y curso. Agregado oficial de Unizar. `n = total` publicado. | Tarjetas y barras sueltas → tasas alineadas. Permite distinguir suspenso de ausencia. |
| Resultados · calificaciones oficiales | Recuento absoluto y cuota de no presentados, suspensos, aprobados de 5 a menos de 7, notables, sobresalientes y matrículas. | Asignatura y curso. Fuente oficial por fila. La barra requiere categorías que sumen el total. | Una distribución por ficha → barras al 100% en la matriz, leyenda única y recuentos en la ficha. |
| Resultados · evolución oficial | Serie anual de aprobados ÷ total, sobre 0–100%. | Cursos publicados para las alternativas en vista. | Lectura por cambio manual de curso → microseries comparables y detalle exacto por año. Sirve para detectar estabilidad y huecos. |
| Resultados · calificación y desviación simuladas | Media = suma de notas ÷ notas registradas. σ poblacional = √(suma de cuadrados ÷ n − media²), con n≥2. Puntos sobre 0–10. | Registros simulados con nota. Asignatura, curso e interés en los agregados. El tramo visual queda limitado al rango. σ describe dispersión en la muestra. | Lollipops y bloque de variabilidad → media ± σ en cada fila y microserie de la media. |
| Resultados · distribución y notas ≥ 9 simuladas | Recuentos y proporciones sobre notas válidas en los intervalos 0–<5, 5–<7, 7–<9, 9–10. Notas ≥ 9 ÷ notas registradas. | Asignatura y curso. Simulación, con `n = graded`. | Tarjetas independientes → distribución y cuota ≥ 9 junto a media y muestra. |
| Resultados · aprobados, no presentados y volumen simulados | Recuento de aprobados o ausentes ÷ registros totales, ×100. El volumen es el recuento de registros. | Asignatura y curso. Simulación, `n = registros`. | Tarjetas → matriz simulada con tasas y denominadores, junto a la distribución de notas. |
| Experiencias · satisfacción | Suma de valoraciones ÷ respuestas válidas, puntos en escala 1–5. | Asignatura y curso. Simulación. Se muestra `n` de valoraciones. | Estrellas por asignatura → cifras alineadas junto a la disposición a repetir. |
| Experiencias · volvería a elegirla | Respuestas afirmativas ÷ respuestas válidas, ×100. | Asignatura y curso. Simulación. El denominador excluye respuestas ausentes. | Anillos → porcentaje, barra 0–100 y `n`. |
| Experiencias · motivos | Recuento por motivo y cuota sobre los registros con motivo. La columna de origen admite un motivo por registro. | Asignatura, curso y motivo. Simulación. Suma de respuestas con motivo como denominador. | Anillo o apilados por asignatura → tabla por motivo, con recuento, porcentaje y agregado opcional. |
| Experiencias · interés previo | La misma media de satisfacción desglosada por interés previo. | Asignatura, curso e interés. Simulación. `n` por celda. | Matriz → escala 1–5 con cifra y denominador visibles. |
| Experiencias · elecciones registradas | Recuento de registros por asignatura y curso. | Simulación histórica. Las series usan un máximo común; las elecciones simuladas no estiman popularidad real. | Columnas y gráfica temporal separadas → recuento y evolución en la misma fila. |
| Esfuerzo · horas semanales | Suma de horas ÷ registros con horas. Horas por semana, escala de origen 0–60. | Asignatura y curso. Simulación, `n = hoursN`. | Barras separadas → filas junto a dificultad y nota media. |
| Esfuerzo · dificultad | Suma de respuestas ÷ respuestas válidas, escala 1–5. | Asignatura y curso. Simulación, `n = difficultyN`. | Marcas separadas → cifra y tamaño de muestra en la misma matriz. |
| Esfuerzo · carga y disponibilidad personal | Suma de medias de las incluidas en un semestre más las anuales. Margen = horas declaradas − suma. | Selección, semestre y disponibilidad declarada. Las horas estimadas proceden de la muestra simulada. Si faltan horas, se muestra suma parcial y se omite el margen. | Calculadora aislada → simulador al lado de las métricas, con inclusión y desglose por asignatura. |
| Esfuerzo · evaluación y actividades | Existencia de extracto y detección de prácticas, proyectos, equipo y evaluación continua por patrón de texto. | Asignatura y versión de guía. Evidencia documental. `n` de encuesta no aplica. Los extractos no permiten deducir porcentajes de evaluación. | Extractos y gráficos de metodologías → matriz y extractos consultables en ficha. |
| Organización · catálogo y disponibilidad | ECTS, curso, periodo, tipo y marca de no ofertada. El resto de oferta queda por confirmar. | Asignatura y plan. Catálogo oficial; no se observan horarios ni grupos. | Columnas, calendario y tabla → tabla operativa y grupos por periodo/curso con ECTS. |
| Organización · estado y objetivo | Pendiente o superada por expediente y presencia en borrador. ECTS superados, restantes y seleccionados por suma. Restantes del plan = máx(0, total − superados). Diferencia del borrador = objetivo − suma del borrador. | Asignatura, plan y borrador declarado. Se avisa si el periodo del borrador y la asignatura difieren. | Cuatro KPI, anillo y cronograma → franja de créditos y acciones en fila. |
| Formación · temas y tecnologías | Coincidencia de vocabulario de la taxonomía de Informática o tecnología explícita en el programa, con estados citada, sin mención y sin extracto. | Asignatura y versión de guía. Taxonomía limitada a categorías disponibles, con fecha, extracto y fuente. | Fichas y matrices paralelas → matriz filtrable junto a la guía de la asignatura fijada. |
| Formación · aprendizaje, orientación y cobertura | Extractos de resultados y orientaciones. Cobertura = temarios con coincidencia ÷ temarios disponibles del grupo, ×100. | Contenido documental por guía y por grupo. `n = temarios disponibles`. La cobertura mide menciones en el texto. | Extractos repetidos y radar → inspección contextual y tabla de cobertura con origen común. |
| Relaciones · compromisos | Puntos de dificultad/nota, horas/satisfacción, nota/satisfacción y horas/dificultad. Cada eje conserva sus unidades y su propio n. | Asignatura y curso. Simulación. Se dibujan pares con ambos datos. Las coordenadas exactas compartidas se agrupan. | Tres diagramas independientes → dispersión configurable coordinada con la matriz. Sirve para explorar asociaciones descriptivas. |
| Relaciones · pertenencia | Arista si la relación asignatura–mención figura en el catálogo, con curso y enlace. | Asignatura, mención y curso. Fuente oficial, sin inferencias sobre requisitos. | Red y listado → red bipartita filtrable con alternativa tabular. |
| Relaciones · similitud | Jaccard = tamaño de la intersección ÷ tamaño de la unión de palabras, ×100. Tokens de cinco o más letras y exclusión de términos genéricos. | Par de temarios. Denominador = vocabulario distinto de ambos. Un 0% exige dos conjuntos comparables. | Selección de una referencia o matriz sin ordenación → matriz navegable por flechas, con dos órdenes, vocabulario compartido y guías. |

## Código y dependencias

La ruta y `decision-workspace.tsx` transmiten el contexto del plan. `student-observatory.tsx` coordina filtros, selección y procedencia. El directorio `features/subjects/observatory/` contiene las tablas y controles comunes, los estilos y las seis vistas agrupadas por tipo de análisis. El modelo `lib/subjects/observatory-comparison.ts` prepara las filas, los huecos temporales, la carga y los puntos coincidentes. `get-observatory-history.ts` incorpora a la consulta el recuento de horas válidas. Este cálculo reutiliza datos existentes. El modelo de series, el histórico y las pruebas quedan en `lib/subjects`. Las utilidades de tarjeta y apilado que usa el comparador de escenarios se conservaron al retirar las vistas antiguas.

La aplicación usa el lockfile existente. Las barras y celdas se construyen con HTML/CSS. Los trazos de series y aristas usan geometría sencilla con alternativas textuales. Los puntos y nodos son botones nativos. Playwright y axe se instalaron temporalmente para la validación.

## Desarrollo y restauración

Desde la raíz del worktree, con el túnel disponible y un `apps/web/.env.local` local configurado para la misma base y el origen elegido:

```bash
pnpm install --frozen-lockfile
pnpm --filter web dev -p 3001
```

Abre `http://localhost:3001/subjects/decision` con una cuenta verificada. Si el puerto 3001 sigue ocupado por el intento previo, usa el puerto 3113 e indica el origen local correspondiente mediante `BETTER_AUTH_URL=http://localhost:3113` al arrancar. La configuración de correo se describe en el README del proyecto.

Comprobaciones del checkout:

```bash
pnpm --filter web exec tsc --noEmit
pnpm --filter web exec eslint src/features/subjects/observatory src/features/subjects/student-observatory.tsx src/features/subjects/decision-workspace.tsx src/features/subjects/historical-indicators.tsx src/app/subjects/decision/page.tsx src/lib/subjects/observatory-comparison.ts src/lib/subjects/observatory-history.ts src/lib/subjects/observatory-visual-model.ts src/lib/subjects/get-observatory-history.ts
node --test apps/web/src/lib/subjects/observatory-visual-model.test.mjs
pnpm --filter web build
```

Para volver al intento sin confirmar, abre el directorio original en `feature/subjects-observatory-redesign`. Para abrir la versión estable sin tocar ese directorio, agrega otro worktree desde `backup/observatorio-antes-rediseno-20261209`. Si necesitas recuperar el intento en ese nuevo checkout estable, aplica primero `git apply --check /ruta/al/intento-anterior.patch` y luego `git apply /ruta/al/intento-anterior.patch`. El parche contiene el código local del observatorio. Los otros cambios locales siguen en el directorio original.

## Validación

- **Escritorio.** En 1440 × 900 con cuatro alternativas, la primera matriz comienza entre y=523 y y=613. En las seis vistas se ven las cuatro filas completas, con la última entre y=779 e y=867, en ambos temas.
- **Capturas.** Seis apartados × cinco tamaños (1920 × 1080, 1440 × 900, 1280 × 800, 768 × 1024 y 390 × 844) × dos temas, más capturas completas a 1440 × 900 antes y después. Se revisó que el desplazamiento horizontal quedase dentro de las matrices. En móvil se necesita desplazamiento vertical para alcanzar algunas tablas.
- **Interacción.** Se probaron 0, 1, 2, 3, 6, 10 y 24 seleccionadas, nombres largos, filtros, curso académico, falta total o parcial de evidencia, ceros, puntos coincidentes, inspección con teclado y toque, exportación CSV y los editores de borrador y escenarios con un fixture identificado. El reflujo adicional al 200% se comprobó mediante zoom CSS.
- **Accesibilidad.** Axe no encontró infracciones en las comprobaciones WCAG configuradas para los seis apartados en ambos temas. Se comprobaron estructura del árbol accesible de Chromium, foco de controles, teclado y movimiento reducido. Queda pendiente una revisión manual con lector de pantalla.
- **Técnica.** TypeScript, lint de los archivos afectados, seis pruebas de unidad y compilación de Next.js correctos. El lint global conserva 11 errores previos en demo, expediente y preferencias, y 3 avisos previos en Erasmus.
- **Integración local.** El build respondió en `/subjects`, `/subjects/demo` y `/api/health/db` con HTTP 200. `/subjects/decision` redirigió a autenticación con HTTP 307. Las capturas y el escenario de prueba usan los componentes reales con datos sintéticos identificados. Queda pendiente verificar el flujo de escritura autenticado de favoritos, borrador y escenarios con una cuenta verificada.

El paquete de evidencias incluye capturas completas, las cinco resoluciones, interacciones, mediciones y resultados de las pruebas. Las exportaciones en la interfaz son CSV. La exportación gráfica SVG del intento local anterior queda fuera de esta versión.
