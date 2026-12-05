# Costes provinciales de vida simulados

La tabla `degree_province_living_costs`, añadida mediante la migración Drizzle
`0012_degree-province-living-costs`, conserva presupuestos mensuales sintéticos
para las 50 provincias y Ceuta y Melilla. La matriz de presupuesto muestra estos
escenarios mediante una comparación y un donut, sin alterar el motor o ranking.
No es una estadística observada ni una oferta de alquiler.

## Escenario y partidas

Versión `province-living-costs-2026-v1`, año de referencia 2026, escenario
`student_shared_room`, moneda EUR, importes por persona y mes:

- `housing_monthly`: una habitación en piso compartido.
- `food_monthly`: compra de alimentos para cocinar en casa.
- `utilities_internet_monthly`: parte individual de luz, agua, calefacción e internet.
- `transport_monthly`: presupuesto para transporte público local.
- `personal_leisure_monthly`: higiene, pequeñas compras y ocio moderado.
- `contingency_monthly`: reserva para pequeños imprevistos.

`total_monthly` es una columna generada por PostgreSQL que suma las seis partidas;
no se puede introducir un total distinto. No incluye matrícula, fianza, mudanza,
coche ni gastos extraordinarios grandes. No se convierte a coste anual sin definir
antes cuántos meses se quiere presupuestar.

## Visualización en la matriz de presupuesto

`GET /api/degrees/living-costs?province=<provincia>` consulta el escenario y versión
anteriores, con alias provinciales del catálogo. Devuelve `data` con provincia,
naturaleza sintética, año, total mensual y las seis categorías. Provincia desconocida:
`data: null`; parámetro vacío o de más de 100 caracteres: 400; fallo de BBDD: 503.

La comparación de la izquierda muestra el presupuesto mensual declarado en el test
frente a `total_monthly`, sin multiplicar por doce. La diferencia
es presupuesto mensual menos coste de vida mensual simulado; un margen favorable no demuestra
viabilidad económica completa porque falta, entre otros gastos, la matrícula.
Un presupuesto desconocido no se sustituye por cero y la comparación no cambia pesos,
restricciones ni resultados del motor.

El formulario compartido por test y perfil recoge euros/mes y permite céntimos.
Las respuestas y preferencias guardan `budget_period: "monthly"` junto a `budget`.
Los datos antiguos sin unidad (o con `annual`) se convierten al leerlos dividiendo
entre doce y redondeando a céntimos; desconocido y cero se conservan. Se marca la
unidad mensual para evitar conversiones repetidas. La copia de BBDD se normaliza
al guardarla de nuevo; no hace falta cambiar el esquema JSON ni actualizar en masa
los registros de otros usuarios. El motor recibe el importe y su unidad mensual;
el presupuesto sigue pendiente de evaluar en el ranking.

El donut de la derecha usa `partida / total mensual × 100`, sin redondear los arcos.
Al pasar el ratón, tocar un sector o enfocarlo con el teclado se muestran categoría,
porcentaje (hasta dos decimales) e importe mensual. También se puede activar desde
la leyenda. El estado inicial muestra el total mensual. Datos ausentes, negativos,
no finitos o desgloses que no cuadran no producen un donut. Al cambiar de provincia
se cancela la petición anterior y no se conserva en pantalla el coste del otro lugar.
Pruebas: `node --test scripts/test-living-cost-view.mjs`.

Los importes son supuestos editoriales: alojamiento y alimentación se fijan por
territorio; el resto usa bandas de coste y una provisión adicional para suministros
en determinados escenarios de invierno. No se han calibrado con una muestra
estadística. La [EPF del INE](https://www.ine.es/dyngs/Prensa/EPF2025.htm) sirve como
referencia de categorías de gasto; **ningún importe provincial de esta carga procede
de la EPF**. Tampoco se presentan presupuestos de hogares como presupuestos estudiantiles.

## Identidad y procedencia

Cada fila tiene código provincial INE de dos cifras, nombre del catálogo,
país, año, escenario, versión, moneda, procedencia editorial, supuestos y fecha
de creación. La clave combina país, código provincial, año, escenario y versión.
Las restricciones impiden importes negativos, monedas distintas de EUR y etiquetas
distintas de `synthetic`. Los futuros datos oficiales requerirán una decisión de
modelo explícita; no se pueden etiquetar como oficiales estas cifras inventadas.

## Carga y consulta

Datos versionados: `data/synthetic/province-living-costs-2026-v1.json`.
Desde la raíz, con la migración aplicada y `apps/web/.env.local` configurado:

```powershell
# Vista previa: valida cobertura e importes sin conectar a la BBDD.
node scripts/province-living-costs.mjs

# Carga en una transacción; repetir no duplica ni sobrescribe filas existentes.
node scripts/province-living-costs.mjs --apply
```

Una modificación de los importes debe publicarse con una versión nueva; la carga
actual conserva la versión ya insertada. La migración se aplicó tras comprobar
que únicamente estaba pendiente la creación de esta tabla. No se modificaron
matrículas, alumnos, ofertas, coordenadas ni publicaciones de KPI.

```sql
SELECT province_code, province_name, housing_monthly, food_monthly,
       utilities_internet_monthly, transport_monthly, personal_leisure_monthly,
       contingency_monthly, total_monthly, data_kind, reference_year
FROM degree_province_living_costs
WHERE simulation_version = 'province-living-costs-2026-v1'
ORDER BY province_code;
```

## Verificación

```powershell
node --test scripts/test-province-living-costs.mjs
node scripts/test-province-living-costs-db.mjs
```

Las pruebas SQL crean un esquema aislado dentro de una transacción que se revierte:
comprueban cobertura, idempotencia, conservación de filas, total calculado y
restricciones monetarias/de procedencia. La carga real se verifica de nuevo leyendo
los 52 registros de su año, escenario y versión.
