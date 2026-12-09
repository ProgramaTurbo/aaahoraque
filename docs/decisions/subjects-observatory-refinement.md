# Refinamiento del Observatorio de Asignaturas

## Evidencia y metodología

La rama de refinamiento parte de `871e662`, el commit de planificación y escenarios que se probó antes del encargo. Se consultó el commit integrado anterior `40a29a2` y el parche recuperable del intento preprofesional para inventariar indicadores, tablas y acciones de consulta. La estructura aprobada se mantiene como punto de partida.

Una consulta PostgreSQL de solo lectura al plan 716 encontró 31 agregados oficiales, todos de 2024–2025. Ninguna asignatura tiene dos cursos de agregados oficiales. La simulación contiene registros entre 2011–2012 y 2025–2026. La antigua columna de aprobados mostraba un punto aislado para las asignaturas cubiertas y carecía de valores para el resto. Ocultar las series unitarias evita una gráfica vacía o con un único punto.

- La matriz de rendimiento usa un curso común. La vista general toma el último curso oficial de la selección. Cuando no lo hay, permite el último curso con datos simulados si se activan las estimaciones. Dentro de cada curso se priorizan los recuentos oficiales y solo se usa la alternativa simulada para una asignatura sin recuentos oficiales. Las poblaciones conservan denominadores independientes.
- La distribución apilada emplea todos los registros, incluidos los no presentados. Para la lectura gráfica se combinan sobresalientes y matrículas en una banda de 9 o más. El desglose oficial mantiene ambas categorías separadas. La tasa de 9 o más se calcula sobre calificaciones. Para la nota media y la desviación se usan únicamente las notas simuladas, cuando el usuario las habilita.
- Una serie temporal necesita al menos dos cursos de la misma procedencia. Se prefieren las series oficiales cuando existen. Si son insuficientes y se han habilitado las estimaciones, se muestra una serie simulada identificada como tal. Los cursos sin observaciones interrumpen la línea.

## Auditoría visual de Resultados

| Indicador | Datos, escala y decisión |
|---|---|
| Aprobados, suspensos y no presentados | Recuentos oficiales o estimados del mismo curso, expresados de 0 a 100% sobre el total registrado. Un único conjunto de columnas permite comparar y ordenar. La barra de aprobados facilita la lectura y las tablas aportan los casos y denominadores. |
| Distribución | Una sola barra horizontal de 0 a 100% por asignatura, en el mismo orden y con el mismo denominador. La leyenda y el detalle explicitan cada tramo. La distribución se omite si los recuentos desglosados no cuadran con el total. |
| Nota media y dispersión | La nota media estimada se compara en la escala 0–10. La antigua gráfica de media y desviación se sustituye por una barra de media en el resumen y una tabla con las dos medidas y sus observaciones. |
| Aprobados y nota media por curso | Se mantiene una vista de evolución con escalas comunes de 0–100% y 0–10. Solo hay una serie si existen al menos dos cursos comparables. Los valores exactos están en un desplegable y el eje temporal solo abarca los cursos de las series representadas. |

## Tablas recuperadas

| Apartado | Lectura detallada |
|---|---|
| Resultados | Casos, tasas y denominadores, distribución, nota y dispersión, observaciones temporales, curso y fuente. |
| Experiencias | Satisfacción, disposición a repetir, motivos con recuento y porcentaje, interés previo con denominador y registros por curso. |
| Esfuerzo | Horas, dificultad y nota con denominadores, composición de la carga semanal, coincidencias metodológicas, evaluación y actividades con enlace a la guía. |
| Organización | Créditos agrupados por curso, periodo y tipo, oferta y estado por asignatura, detalle del borrador y catálogo. |
| Formación | Evidencia por tema o tecnología, cobertura con denominadores, temario, resultados de aprendizaje, orientaciones y documentos originales. |
| Relaciones | Coordenadas y observaciones de la dispersión, pertenencia documentada a menciones y similitud entre parejas con ambos enlaces. |

Cada tabla detallada se abre bajo demanda, admite ordenación y exportación CSV. Las etiquetas de procedencia del componente compartido ahora se muestran como texto secundario. Las leyendas de gráficos, la identificación por asignatura y las advertencias siguen teniendo su tratamiento funcional. Próximo semestre reutiliza ese cambio de estilo. Mis escenarios conserva sus tres vistas de comparación y sus controles de análisis, al retirar su cuarta vista y el cálculo de dominancia.

## Restauración y comprobación

El commit `871e662` sigue disponible en `feature/subjects-planning-and-scenarios`. Ejecuta `pnpm --filter web dev -p 3001` desde el checkout que quieras revisar, con su configuración local. Desde el worktree nuevo se pueden ejecutar `pnpm --filter web exec tsc --noEmit`, `pnpm --filter web build` y `node --test apps/web/src/lib/subjects/{academic-outcomes,observatory-visual-model,semester-analysis}.test.mjs`.

Chromium verificó los seis apartados a 1440 y 390 píxeles, en modo claro y oscuro. Se abrieron 21 tablas de detalle con datos de prueba y se probó la ordenación mediante teclado. También se verificó la asignatura enfocada en la dispersión, la metodología por icono, los filtros y la procedencia de las series. Las doce comprobaciones de axe no detectaron incidencias en los apartados revisados. La consola del navegador no registró errores durante esas comprobaciones.

La vista de Resultados se verificó con datos reales del plan 716 consultados en solo lectura. En Próximo semestre y Mis escenarios se revisaron las tres vistas de comparación, la elección de referencia y el flujo de editar o duplicar una alternativa y cargarla en el borrador. Esas pruebas usaron datos de prueba y no ejecutaron escrituras de sesión ni de base de datos. La vista previa del build final queda en el puerto 3123 y la ruta protegida mantiene su inicio de sesión.

Compilación de Next.js, TypeScript, 14 pruebas unitarias y ESLint de los archivos modificados completados. El ESLint general conserva las mismas 11 incidencias y 3 avisos de la rama de partida, en la demo pública, el expediente, las preferencias y Erasmus.
