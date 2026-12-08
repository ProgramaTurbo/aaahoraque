# KPI académicos y laborales de Carreras

Implementación: 23 de noviembre de 2026. Generador vigente `academic-trajectories-v1.1`; fórmulas `degree-kpis-v1`.

## Alcance y auditoría

Se incorpora un observatorio de trayectorias sintéticas en los resultados personalizados, debajo del mapa de provincias. No modifica el cuestionario, sus puntuaciones, la clasificación vocacional ni FastAPI. Los KPI describen una simulación, no probabilidades individuales de admisión o éxito.

Se reutilizan Next.js 16, React, PostgreSQL 17, Drizzle y Recharts. La oferta concreta es `degree_offerings.id`, que relaciona titulación, universidad y centro. Una titulación puede tener muchas ofertas; la comparativa exige el mismo `degrees.id`, no una coincidencia del nombre. QEDU aporta un enlace al UUID del catálogo y datos de localización/admisión; su hash de importación no se considera un identificador RUCT ni contiene estas cinco estadísticas oficiales por centro.

Ya existían `synthetic_students`, `synthetic_academic_results` y generadores SQL de notas. Esos resultados por asignatura no proporcionan por sí solos una trayectoria anual, una graduación o un seguimiento laboral. Se conserva su contenido y se amplía la tabla de estudiantes con campos opcionales para las cohortes nuevas. Los estudiantes antiguos quedan con `cohort_id = NULL` y no se incluyen en estos cálculos. No se actualizan los millones de resultados anteriores ni se generan nuevos resultados por asignatura con este simulador.

## Arquitectura, entidades y migración

Las migraciones aditivas `apps/web/drizzle/0007_degree-academic-kpis.sql` y `0008_degree-kpi-value-integrity.sql` se generaron con Drizzle y se revisaron y probaron en un esquema aislado con rollback antes de aplicarse mediante `drizzle-kit migrate` a la BBDD configurada. Incluyen snapshots de esquema y entradas del journal. La segunda refuerza valores finitos, unidades y nulabilidad coherente del denominador y seguimiento. No usan `drizzle-kit push`.

| Entidad | Finalidad |
| --- | --- |
| `simulation_runs` | Semilla, versión del generador, configuración completa, fecha, estado y resultado de calibración. |
| `synthetic_cohorts` | Oferta, plan, ejecución, ingreso, tamaño, final de seguimiento, ECTS y duración teórica. |
| `synthetic_students` | Conserva las columnas existentes y añade cohorte, ingreso, graduación, estado, última matrícula, motivo de salida y variables latentes. No contiene identidades personales reales. |
| `student_enrollments` | Una matrícula por estudiante/curso, créditos evaluables y reconocidos separados, bloques superados identificables. La oferta se obtiene de su cohorte. |
| `student_employment` | Observación fechada posgraduación, meses transcurridos, estado laboral, relación con estudios y conocimiento del resultado. |
| `degree_kpi_snapshots` | Agregados con numerador, denominador, valor nullable, unidad, muestra, estado, fuente, referencia, población, versión y ejecución. |
| `degree_kpi_publications` | Selecciona la ejecución sintética publicada para cada oferta. Cambiarla conserva las anteriores. |

Hay FK, índices de consulta, identidades únicas y checks de estados, créditos y tasas. Triggers diferidos comprueban la coherencia entre alumno, cohorte, plan, créditos, graduación y empleo al completar la transacción. La publicación exige una ejecución completada con snapshots para la oferta. Una FK compuesta impide vincular un snapshot a una cohorte de otra oferta o ejecución. Los snapshots oficiales requieren referencia y no tienen ejecución sintética.

Los créditos superados se representan mediante bloques únicos por alumno; no se vuelve a acreditar un bloque ya superado. El simulador no recrea asignaturas reales: son unidades de avance sintéticas. Una transferencia conserva el estudio de origen y el motivo `degree_change`; no inventa una titulación de destino. Simular la trayectoria posterior requeriría episodios vinculados adicionales.

## Fórmulas y reglas

Un año académico `2020` significa septiembre de 2020 a junio de 2021. El final de observación es junio del año siguiente a `observationEndYear`.

| Indicador | Fórmula exacta | Población y limitaciones |
| --- | --- | --- |
| Duración media | `Σ(graduationYear − entryYear + 1) / graduados` | Solo graduados. No estima la duración de quienes siguen estudiando. |
| Graduación en tiempo previsto | `graduados con duración ≤ duración teórica / ingresos originales × 100` | Solo una vez concluido el período teórico de la cohorte. No es la tasa oficial de graduación que admite un año adicional. |
| Abandono del estudio | `salidas confirmadas / ingresos originales × 100` | Sin graduación y con dos cursos consecutivos observables sin matrícula. Una ausencia no basta y puede haber retorno antes de confirmarse la salida. Incluye cambios de titulación como salida del estudio original, sin equipararlos al abandono del sistema. |
| Rendimiento | `Σ ECTS superados / Σ(ECTS matriculados − ECTS reconocidos) × 100` | Ponderado por créditos. Los matriculados de este modelo incluyen los reconocidos, que se restan antes de evaluar. No es una media de porcentajes individuales. |
| Empleo relacionado a 12 meses | `graduados con empleo relacionado / graduados con estado laboral conocido × 100` | Graduados elegibles con 12 meses observables. Tolerancia 11–13 meses: observación más próxima a 12; en empate, la más reciente. El estado desconocido no equivale a desempleo. |

Cobertura laboral: `conocidos / graduados elegibles × 100`; se presenta además de la tasa de empleo, con sus recuentos. Un empleo anterior no sustituye la observación comparable a los doce meses. Esta tasa no equivale a afiliación a la Seguridad Social de QEDU.

Cada cálculo conserva numerador, denominador, referencia y fin de observación. Con denominador cero devuelve `null`; nunca cero artificial. Los estados son `available`, `insufficient_data`, `immature_cohort` y `unavailable`, con motivo específico para ausencia de información laboral. El mínimo muestral es configurable, por defecto 10 personas de la población válida. En empleo se aplica a los casos conocidos; en duración a los graduados. La inmadurez tiene prioridad sobre el tamaño muestral.

Los porcentajes deben estar entre 0 y 100, con numerador ≤ denominador. **La duración es una media de años: su numerador es una suma de años y puede superar al número de graduados.** Aplicarle esa desigualdad sería incorrecto. Los créditos de origen tienen dos decimales y se suman en centésimas enteras; las razones conservan precisión completa. Solo la presentación redondea a un decimal.

Se guardan cinco resúmenes por cohorte de ingreso y series diferenciadas: rendimiento por curso, duración/empleo por promoción de graduación y graduación/abandono por cohorte de ingreso. Las líneas anuales y de egreso identifican por separado la cohorte original, evitando mezclar poblaciones silenciosamente.

## Simulación y calibración

La configuración usa camelCase, como los contratos TypeScript del proyecto. El ejemplo completo está en `data/synthetic/degree-kpis-example.json`.

| Parámetro | Función |
| --- | --- |
| `offerings` | UUID de oferta y plan; duración teórica explícita por oferta. |
| `cohortSize`, `entryYears`, `observationEndYear` | Tamaño, cohortes y ventana observada. También se admite un único `entryYear`. |
| `degreeDurationYears`, `totalEcts`, `defaultAnnualEcts` | Duración y créditos; el administrador obtiene los ECTS del plan y rechaza discrepancias explícitas. |
| `targetAcademicPerformance`, `targetDropoutRate`, `targetRelatedEmploymentRate` | Objetivos de calibración, en 0–1; no resultados garantizados. |
| `preparationDistribution`, `persistenceDistribution` | Media y dispersión de variables latentes correlacionadas. |
| `annualProgressVariability` | Variabilidad anual del avance. |
| `employmentFollowupCoverage` | Probabilidad de disponer de seguimiento laboral. |
| `randomSeed`, `minimumSamples` | Reproducibilidad y umbral de publicación numérica. |
| `calibration` | Intentos máximos y tolerancias de rendimiento, abandono y empleo. |
| `calibrationReference` | Referencia documental opcional cuando se utilizan objetivos externos comprobados. |

El administrador mezcla de forma determinista la semilla base con oferta y cohorte. La preparación y persistencia influyen conjuntamente en los años matriculados, carga, progreso y continuidad. Se permite una interrupción con retorno; dos ausencias seguidas confirman la salida. Los ECTS se acumulan hasta completar el plan y después no se generan matrículas del mismo estudio. El empleo solo se observa tras graduación y seguimiento suficiente. No hay cinco sorteos independientes para producir cinco KPI finales.

La calibración repite la simulación con la misma semilla y ajusta probabilidades de entrada dentro de 0–1. Conserva intentos, objetivos efectivos y convergencia en `simulation_runs.config_json.report`. No altera los KPI resultantes ni corrige trayectorias a mano. Los indicadores todavía no observables no se usan como si valieran cero para ajustar parámetros. Una cohorte reciente puede no permitir comprobar todos los objetivos: se conserva la falta de convergencia y la interfaz la advierte. Una discrepancia al agotar intentos no convierte el escenario en una estadística real.

El escenario incluido es genérico, con idénticos parámetros de partida en los centros. No se ha calibrado con tasas oficiales por universidad. Una configuración puede incluir parámetros específicos por oferta y su referencia, pero no hay importador automático de estadísticas oficiales ni ajuste estadístico validado por ámbito.

## Operaciones administrativas

Requiere Node 24 y la conexión del proyecto: `apps/web/.env.local`, `DATABASE_URL` o `DEGREE_KPI_ENV_FILE`. No versionar credenciales. Ejecutar desde la raíz del repositorio:

```powershell
# Consultar UUID de ofertas y planes (hasta 100 filas)
node scripts/degree-kpis.mjs catalog
node scripts/degree-kpis.mjs catalog --degree 456f96a8-fa14-5bb0-a184-36cc8524fcbc

# Generar sin cambiar lo publicado; revisar el informe de calibración
node scripts/degree-kpis.mjs generate --config data/synthetic/degree-kpis-example.json

# Listar ejecuciones y número de ofertas que las tienen publicadas
node scripts/degree-kpis.mjs runs

# Publicar la ejecución elegida (reemplazar el UUID por el obtenido)
node scripts/degree-kpis.mjs publish fb73ec12-8208-53e5-a4f8-4130a6fbd204

# Recalcular agregados desde las mismas trayectorias, sin regenerar alumnos
node scripts/degree-kpis.mjs recalculate fb73ec12-8208-53e5-a4f8-4130a6fbd204

# Crear una ejecución nueva y conservar la anterior
node scripts/degree-kpis.mjs generate --config data/synthetic/degree-kpis-example.json --tag revision-2
```

La misma configuración, versión y etiqueta reutiliza la ejecución completada en lugar de duplicar registros. La etiqueta nueva crea otra ejecución; la semilla sigue controlando las trayectorias. Cambiar semilla produce otro escenario. La publicación se realiza aparte o con `--publish`; publicar una ejecución antigua permite volver a ella. No se eliminan ejecuciones ni snapshots oficiales. El recálculo actualiza exclusivamente los snapshots sintéticos de esa ejecución y versión de fórmula; una versión futura puede coexistir con la anterior.

Para añadir una titulación y centro **ya existentes en el catálogo**, localizar su oferta y plan con `catalog`, copiar una configuración y añadir ambos UUID y la duración teórica verificada. No deducir automáticamente duración desde ECTS: el catálogo no tiene ese campo. El ejemplo presupone un escenario de cuatro cursos. Si el catálogo todavía no contiene la oferta, incorporarla mediante su procedimiento compartido antes de simular; este comando no crea universidades, centros ni titulaciones.

Límites por ejecución: 30 ofertas, 12 cohortes y 10 000 estudiantes por cohorte; inserciones por lotes de 250. Una cohorte se simula en memoria y toda la ejecución se guarda transaccionalmente. Para una carga masiva conviene dividir configuraciones y supervisar recursos; no hay cola de tareas ni generación pública.

Para aplicar la migración en otro entorno, revisar primero el journal y ejecutar desde `apps/web`:

```powershell
$env:DRIZZLE_ENV_FILE='.env.local'
node node_modules/drizzle-kit/bin.cjs migrate
```

## API y presentación

### Retirar únicamente cohortes anteriores a 2020

Para conservar todos los alumnos de ingreso 2020–2026, incluso dentro de una ejecución antigua que también contenga 2015, 2016 o 2017, utilizar el borrado **por cohorte**, no el de ejecuciones completas:

```powershell
# Solo previsualiza y crea un manifiesto nuevo (no sobrescribe archivos existentes)
node scripts/degree-kpis.mjs delete-before-2020 --manifest limpieza-antes-2020.json
# Tras revisar cohortYears y counts, elimina exclusivamente lo seleccionado
node scripts/degree-kpis.mjs delete-before-2020 --manifest limpieza-antes-2020.json --confirm-delete
```

Selecciona `synthetic_cohorts.entry_year < 2020` únicamente para las versiones del simulador de Carreras `academic-trajectories-v1`, `academic-trajectories-v1.1` y `academic-encouraging-v1`, con fuente sintética. No selecciona alumnos antiguos sin cohorte de Carreras, datos oficiales ni los resultados por asignatura del generador V4. Una fecha antigua en metadatos de auditoría o en estadísticas oficiales no se borra por este comando.

Se validan de nuevo el año, identidad y recuentos del manifiesto y se bloquean las ejecuciones implicadas. El borrado transaccional elimina los snapshots de esas cohortes, empleo, matrículas, alumnos y cohortes seleccionados. Solo retira una publicación si su oferta/ejecución se queda sin ninguna cohorte conservada. Una ejecución mixta mantiene sus cohortes y publicación de 2020 en adelante. Los metadatos de ejecución se conservan para auditoría con `config_json.retention.deletedCohorts`; una repetición exacta del generador antiguo se rechaza para no dar por completa una ejecución parcialmente retirada ni recrear esas cohortes inadvertidamente. El recálculo trabaja sobre las cohortes conservadas.

El comando cancela si hay resultados por asignatura vinculados a los alumnos seleccionados, si otro generador mantiene bloqueada una ejecución o si el manifiesto cambió. Es irreversible después de confirmar. Las pruebas comprueban la selección por año, protección de 2020–2026, datos oficiales y generadores ajenos; la suite SQL incluye una ejecución mixta de 2016/2024 y comprobación del recálculo tras la eliminación.

El borrado informa del comienzo y final de cada etapa y emite un aviso de espera cada veinte segundos mientras una etapa tarda. Los mensajes anteriores a la confirmación son operaciones de una transacción todavía no confirmada. La comprobación de resultados por asignatura se ejecuta con un hash join y `work_mem` de 32 MB por operación, limitado al ámbito de esa comprobación; se restauran los ajustes previos antes de continuar. Esta elección evita el plan de búsquedas individuales que se detectó durante una ejecución real de más de treinta minutos. Es una mejora de planificación, no una garantía de duración; los DELETE y sus comprobaciones de FK también pueden tardar. No elimina controles de integridad ni cambia los alumnos seleccionados. Una ejecución ya arrancada conserva su código anterior y no recibe estas mejoras hasta reiniciarse.

### Borrado exclusivo de la carga anterior del catálogo

El comando `delete-previous-catalog` reconoce dos cargas anteriores: el preset inicial de versión `academic-trajectories-v1.1` y etiqueta `catalog-v1` (100 alumnos por cohorte, tres cohortes maduras), y el escenario favorable de versión `academic-encouraging-v1` y etiqueta `catalog-encouraging-2016-2026-v1` (100 alumnos en once cohortes). Exige todos los parámetros exactos del preset y comprueba además el UUID determinista de la ejecución. **Protege la nueva carga de 2020–2026.** No basta con que un registro sea sintético o antiguo. La detección se basa en la configuración guardada, no en el estado actual del catálogo. Las cargas con etiquetas o parámetros personalizados quedan fuera.

Desde la raíz del repositorio, primero crear y revisar un manifiesto:

```powershell
node scripts/degree-kpis.mjs delete-previous-catalog --manifest cleanup-old-kpis.json
```

Esta operación no borra datos. Guarda UUID de ejecuciones y recuentos de alumnos, matrículas, empleo, cohortes, snapshots y publicaciones. El archivo se crea sin sobrescribir otro existente; para repetir una previsualización usar otro nombre.

Después de revisar ese mismo archivo, el usuario puede ejecutar el borrado definitivo:

```powershell
node scripts/degree-kpis.mjs delete-previous-catalog --manifest cleanup-old-kpis.json --confirm-delete
```

El borrado es irreversible y transaccional. Revalida cada ejecución y exige los mismos recuentos que en la previsualización; si han cambiado, pide una nueva previsualización. No permite borrar una ejecución bloqueada por un generador activo. Si los alumnos tienen resultados por asignatura vinculados, cancela para proteger ese historial. Elimina únicamente las publicaciones y snapshots sintéticos de esas ejecuciones, sus seguimientos laborales, matrículas, alumnos, cohortes y metadatos de ejecución, en el orden de sus FK.

Conserva el escenario favorable de 2020–2026, las cargas con otras etiquetas o configuraciones, los datos oficiales, el catálogo, los planes, las asignaturas y los alumnos/resultados sintéticos antiguos. Si una oferta todavía publicaba la ejecución eliminada, quedará sin KPI de esa carga hasta publicar otra. No se utiliza `TRUNCATE` ni un borrado global por versión del generador. Al ampliar la selección a las dos cargas, crear un manifiesto nuevo: uno creado antes solo contiene los UUID seleccionados entonces. Las pruebas cubren la identidad exacta de ambas cargas y la protección de 2020–2026, incluido el rechazo de una etiqueta antigua aplicada a su configuración.

### Carga para todas las ofertas del catálogo

#### Escenario favorable, cohortes 2020–2026

Se añade el escenario versionado `academic-encouraging-v1`, separado del generador base para conservar la identidad de las cargas anteriores. Para generar una ejecución nueva y publicarla:

```powershell
node scripts/degree-kpis.mjs generate-catalog --scenario encouraging --assume-annual-ects 60 --publish
```

Para previsualizar sin insertar, sustituir `--publish` por `--dry-run`. El preset utiliza 100 alumnos en cada una de las siete cohortes 2020–2026 y fin del escenario en el curso 2026/27. Este último es una proyección sintética: `observationEndYear=2026` representa junio de 2027, no resultados observados a noviembre de 2026. Se pueden especificar `--from-year`, `--to-year` y `--observation-year`, sin superar doce cohortes por ejecución ni simular indicadores maduros antes de su ventana.

Los intervalos objetivo son duración media 4–6 cursos, graduación en tiempo previsto 70–90 %, abandono 0–15 %, rendimiento 60–90 % y empleo relacionado a doce meses 60–90 %. La duración del plan de este escenario se limita explícitamente a 4–6 cursos a partir de sus ECTS. **Es una hipótesis demostrativa; no sustituye ni verifica la duración oficial de ninguna oferta**, tampoco en planes que realmente sean más cortos o largos. La procedencia lo indica en cada snapshot.

La mayor proporción de graduados a tiempo se deriva de una distribución de preparación favorable: los alumnos con preparación suficiente completan su carga anual, mientras otros pueden suspender, continuar o abandonar. La preparación alta puede permitir finalizar un curso antes en planes de más de cuatro años. La carga se ajusta al plan y se limita a 120 ECTS anuales; nunca se acreditan otra vez bloques superados ni se matricula después de graduarse. La persistencia es mayor y la probabilidad objetivo de empleo relacionado es 75 %, con seguimiento conocido del 90 %.

La calibración determinista comprueba los cinco rangos en los KPI evaluables y ajusta parámetros de entrada hasta ocho veces. No cambia numeradores, denominadores ni valores calculados para encajarlos. Si solo falta seguimiento no repite simulaciones inútiles: conserva los valores nulos. No se garantizan todos los intervalos para cualquier combinación de semilla/tamaño/ventana; se conservan las discrepancias en el informe. El resultado final añade `outsideTargetRanges` para los valores publicados que quedan fuera, `cohortsAwaitingFollowup` para las cohortes todavía sin suficiente seguimiento y `cohortsWithMissingKpis` para ausencias no explicadas por esa ventana.

La etiqueta predeterminada es `catalog-encouraging-2020-2026-v1`; por tanto, la nueva carga no se confunde con la anterior de 2016–2026. Se conservan los registros antiguos, y la nueva ejecución pasa a estar publicada al completar cada lote. Para un catálogo de 3934 ofertas, la previsión es de **2 753 800 estudiantes**, 700 por oferta, y 395 lotes mientras no cambie la selección de planes. La carga masiva no se ejecuta automáticamente al modificar el script; tampoco se eliminan cargas previas.

Ejemplo histórico obtenido durante las pruebas del escenario favorable, 100 alumnos, semilla 42, 240 ECTS y cohorte 2016: duración 4,19 cursos, graduación en tiempo 85 %, abandono 0 %, rendimiento 82,65 % y empleo relacionado 69,74 %. Esa cohorte ya no pertenece al intervalo predeterminado actual. Son resultados de la simulación, no estadísticas de una universidad. Las pruebas comprueban reproducibilidad, integridad, versiones separadas, siete cohortes, rangos en muestras maduras y nulos en la cohorte 2026; también se comprueba persistencia/recálculo en un esquema SQL revertido al terminar.

Para disponer de KPI de demostración en cualquier grado y centro, se ha añadido una carga por lotes. La configuración de tres ofertas de Informática no cubre el catálogo completo.

```powershell
# Previsualizar volumen y ofertas sin plan, sin insertar datos
node scripts/degree-kpis.mjs generate-catalog --assume-annual-ects 60 --dry-run

# Generar y publicar en lotes de diez ofertas
node scripts/degree-kpis.mjs generate-catalog --assume-annual-ects 60 --publish
```

Por defecto crea tres cohortes de 100 alumnos por oferta, con seguimiento hasta junio de 2026. Los años de ingreso se eligen antes de `2025 − 2 × duración simulada − 2`, para permitir retrasos y seguimiento laboral. La duración se calcula únicamente como **supuesto del escenario**, `techo(ECTS / 60)`, y queda identificada en la procedencia como no oficial. El parámetro explícito `--assume-annual-ects` acepta ese supuesto: no sustituye una verificación de la duración oficial. Para comparaciones con validez oficial debe usarse `generate --config` con duraciones verificadas.

El plan se selecciona por oferta, priorizando uno oficial con ECTS positivos; después, sintético y otros estados, con desempate estable por año de implantación y UUID. No cambia el catálogo ni crea planes. Las ofertas sin plan válido se informan como excluidas; no se inventa su carga de créditos.

La previsualización del 23 de noviembre de 2026 encontró 3934 ofertas válidas, 395 lotes y 1 180 200 alumnos previstos. Esa cantidad corresponde a 300 por oferta, no por titulación completa. El comando muestra avances por lote y comprueba al terminar las cohortes publicadas que aún no tienen cinco KPI disponibles. No fuerza valores para llenar huecos. Los fallos, exclusiones o KPI pendientes producen un código de salida distinto de cero y un informe.

Se puede cambiar el tamaño con `--cohort-size 200`, el final de observación con `--observation-year 2025` y la etiqueta con `--tag catalog-v2`. Repetir la configuración y etiqueta reutiliza lotes completados. Una ejecución fallida requiere otra etiqueta; los lotes que ya se publicaron se conservan. La publicación es por lote y no es una sustitución atómica de todo el catálogo. No elimina los datos previos ni modifica fuentes oficiales. Esta carga puede tardar y ocupar espacio: se ha validado con un esquema aislado; la carga completa no se ejecutó automáticamente.

Tener muestras grandes permite probar las visualizaciones y cálculos, pero no proporciona evidencia estadística real sobre universidades. Los resultados siguen describiendo escenarios sintéticos.

`GET /api/degrees/kpis?offering=<UUID>&source=synthetic&year=2016&page=1` devuelve únicamente agregados publicados: oferta, cohortes disponibles, cinco snapshots, comparativa de hasta 12 ofertas del mismo grado, calibración resumida y series históricas. `source=official` es independiente; sin estadísticas oficiales publicadas devuelve una colección vacía. No se hace fallback a cifras sintéticas bajo una etiqueta oficial.

Sin año explícito se prefiere la cohorte más reciente con los cinco KPI disponibles; si no existe, la madura más reciente con idoneidad disponible. Las comparativas priorizan centros con snapshots, conservan paginación y advierten su alcance. Se exige la misma fuente, fórmula, población, cohorte y final de observación; en idoneidad también duración teórica. Los datos incompatibles o nulos aparecen en la alternativa textual y no como barras de valor cero. No se calculan métricas globales a partir de una página.

El histórico está acotado a 1500 snapshots y se avisa si queda truncado. Las consultas leen índices/agregados, nunca recorren los resultados antiguos por asignatura ni vuelven a simular estudiantes. Se utiliza `no-store` para reflejar una publicación nueva; falta medir y optimizar una caché de agregados si aumenta el tráfico.

`GET /api/degrees/kpis/methodology` publica definiciones y versiones. No hay POST de generación o recálculo. Parámetros inválidos: 400; oferta ausente: 404; operación no soportada: 405; error de consulta: 503. Antes de aplicar la migración se presenta un estado no inicializado. Un fallo de cálculo administrativo queda registrado como ejecución fallida, sin publicar sus resultados; no se presenta como un cero al usuario.

`DegreeKpiDashboard` reutiliza tarjetas, colores y Recharts. Ofrece selectores de oferta, fuente y cohorte, cinco tarjetas, barras por centro, líneas históricas y panel metodológico. Los gráficos leen el mismo `snapshot.value` que las tarjetas; no recalculan tasas. Los valores tienen alternativa textual, controles etiquetados y estados de carga/error. El mapa conserva sus comportamientos anteriores.

## Ejemplo publicado y comprobaciones

Ejecución vigente de ejemplo: `fb73ec12-8208-53e5-a4f8-4130a6fbd204`. Incluye Ingeniería Informática en Complutense, EINA Zaragoza y Politécnica de Teruel; 100 estudiantes por oferta y cohortes 2016, 2018 y 2024. Son 9 cohortes, 900 estudiantes y 225 snapshots en esta ejecución. La ejecución inicial de validación `b1be05fa-6e63-599b-a788-075c63b752f9` se conserva, sin publicarse, como ejemplo de preservación de versiones.

Ejemplo **sintético** de Complutense, ingreso 2016, observación hasta junio de 2026:

| KPI | Cálculo | Presentación |
| --- | --- | --- |
| Duración | 533 cursos / 90 graduados | 5,9 años |
| En tiempo previsto | 3 / 100 | 3,0 % |
| Abandono del estudio | 10 / 100 | 10,0 % |
| Rendimiento | 22 908,44 / 27 725,57 ECTS | 82,6 % |
| Empleo relacionado | 43 / 72 conocidos | 59,7 % |
| Cobertura laboral | 72 conocidos / 90 elegibles | 80,0 % |

Estos valores describen exclusivamente el escenario: no deben citarse como resultados reales del centro. Un registro de alumno contiene solo un UUID sintético, cohorte, preparación/persistencia numéricas, años y estado. Sus matrículas contienen créditos y bloques anuales; el seguimiento laboral contiene fecha y estado. Ninguno de esos historiales se envía a la interfaz pública.

Ejemplo de registros realmente generados en esa ejecución, consultables solo en administración: estudiante sintético `02871d3b-e246-5082-a4eb-6ddf6ad313fd`, ingreso 2016, graduación 2021, estado `graduated`, última matrícula 2021. Su duración se deriva como `2021 − 2016 + 1 = 6` cursos; no se ha sorteado por separado.

| Curso inicial | ECTS matriculados | ECTS superados | ECTS reconocidos |
| --- | --- | --- | --- |
| 2016 | 64,06 | 58,06 | 0,00 |
| 2017 | 63,16 | 63,16 | 0,00 |

Se conservan también las matrículas posteriores hasta completar el plan; estas dos filas son un extracto, no la trayectoria completa ni la base de los agregados de toda la cohorte.

Comandos de verificación:

```powershell
node --test apps/web/src/lib/degrees/kpi-model.test.mjs apps/web/src/features/degrees/*.test.mjs
node scripts/test-degree-kpis-db.mjs
# Con la web arrancada y el ejemplo publicado
node scripts/test-degree-kpis-api.mjs
# Desde apps/web
node node_modules/typescript/bin/tsc --noEmit
node node_modules/next/dist/bin/next build --webpack
```

Las pruebas unitarias cubren A–G, I–J y estados adicionales: 4/5/6 años, 60/100 graduados a tiempo, dos ausencias, ponderación de créditos, 60/80 empleos con cobertura 80/100, inmadurez, null/0, reproducibilidad, observación laboral comparable, bloques repetidos y matrículas posgraduación. La integración comprueba H, migración completa, conservación de alumnos antiguos, idempotencia, selección de publicación, recálculo idéntico y checks SQL. Se ejecuta en un esquema temporal dentro de una transacción que se revierte, sin cambiar tablas públicas.

Validación: 33 pruebas JavaScript y 20 del motor superadas; 13 comprobaciones de integración SQL superadas; API, tipos y build de producción superados. Comprobación en navegador del flujo del test, cinco tarjetas, comparación de tres centros, histórico, cohorte reciente, ausencia de estadísticas oficiales y tamaños de escritorio/móvil. El lint de los archivos modificados pasa. El lint global falla por errores previos en `subjects/demo/page.tsx`, `features/subjects/academic-state.tsx` y `features/subjects/decision-preferences.tsx`, además de avisos en Erasmus. No se modifica el trabajo de otros módulos para corregirlos.

## Límites y próximos pasos

### Limpieza por lotes de cohortes anteriores a 2020

`delete-before-2020 --manifest limpieza-antes-2020-revision.json --confirm-delete`
confirma ahora una transacción por lote de 10 cohortes. Se puede ajustar con
`--batch-size 1` hasta `--batch-size 100` (son cohortes, no alumnos).
Cada lote valida identidad, año, fuente sintética y versión del generador de
Carreras, comprueba los recuentos actuales contra los máximos del manifiesto y
protege alumnos vinculados a resultados por asignatura de otros módulos.
Los recuentos globales de la previsualización ya no se comparan por igualdad
con cada lote parcial. El alcance sigue limitado a los UUID del manifiesto.

Los hijos, las cohortes y su auditoría se borran/actualizan dentro de la misma
transacción. `status: committed` indica que el lote ya está confirmado; los
mensajes `running` solo indican espera. Si hay un fallo, los lotes previos se
conservan y el lote en curso se revierte. Para continuar, se repite el mismo
comando con el mismo manifiesto: una cohorte ausente solo se omite si existe
su registro exacto en `simulation_runs.config_json.retention.deletedCohorts`.
Si falta sin auditoría, se detiene la limpieza. Se conservan las ejecuciones
para auditoría, las cohortes desde 2020 y los datos ajenos al simulador.

Antes de repetir tras una desconexión, comprobar que la ejecución anterior
ya no está activa en PostgreSQL. El tamaño de lote limita el trabajo perdido,
pero no garantiza un tiempo de ejecución: depende del servidor, índices y E/S.
Pruebas sin conexión: `node --test scripts/test-degree-kpi-retention.mjs
scripts/test-degree-kpi-catalog.mjs`; incluyen fallo y reversión del lote,
reanudación con otro tamaño, repetición idempotente y datos protegidos.

No hay validación externa de las probabilidades ni estadísticas oficiales laborales por centro cargadas. La duración está condicionada a haberse graduado y el abandono es una definición operativa al final del seguimiento, no una predicción individual ni una definición oficial intercambiable. Los retornos posteriores a una salida confirmada, simultaneidad de estudios y trayectorias de destino no se simulan. Los reconocimientos están soportados por el modelo y los cálculos, pero el generador inicial asigna cero.

La edición de parámetros y selección de ejecución son administrativas mediante CLI. Falta un importador oficial con metodología equiparable, intervalos de incertidumbre, estudios de sensibilidad y calibración por ámbito/fecha con referencias verificadas. Cualquier incorporación al ranking vocacional requiere otra decisión de diseño; esta implementación no lo utiliza.

Archivos principales: `src/lib/degrees/kpi-model.ts`, `kpi-presentation.ts`, `kpi-admin.mjs`, `kpi-repository.ts` y `kpi-model.test.mjs` bajo `apps/web`; esquemas `academic-simulations.ts`, `academic-kpis.ts`, ampliación de `synthetic.ts` y exports; API `app/api/degrees/kpis`; componente `features/degrees/degree-kpi-dashboard.tsx` e integración en `degree-location-map.tsx`; migración y metadatos; tres scripts administrativos/de pruebas, configuración de ejemplo y scripts npm de la raíz.
