# Tiempos simulados entre capitales provinciales

Implementación inicial: 5 de diciembre de 2026. Consulta visual junto a movilidad, sin uso en el ranking.

## Alcance y procedencia

Se incluyen las 50 capitales provinciales y Ceuta/Melilla (52 referencias, códigos INE 01–52). La capital de Asturias es Oviedo, la de Pontevedra es Pontevedra; Baleares se representa por Palma, Las Palmas por Las Palmas de Gran Canaria y Santa Cruz de Tenerife por su capital. No se representan todos los municipios o islas de cada provincia.

Los puntos de población proceden de CartoCiudad/IGN, consultados el 5 de diciembre de 2026, con identidad municipal exacta y registro geográfico conservado. Vitoria-Gasteiz utiliza su entidad singular del NGBE por no aparecer como población en la consulta. Son referencias urbanas aproximadas, no domicilios, estaciones ni centroides provinciales. La identidad de las capitales se contrasta con [IGN](https://www.ign.es/resources/ane/Informacion_Geografica_Destacada/IGN_INFOGEO_PROVINCIAS.html).

**Todos los tiempos son sintéticos**, no horarios, rutas verificadas ni duraciones observadas. Se consultó [Renfe Data](https://data.renfe.com/dataset/horarios-de-alta-velocidad-larga-distancia-y-media-distancia): ofrece GTFS de alta velocidad, larga y media distancia, pero no una matriz completa comparable de capital a capital con accesos y transbordos. Esta versión no importa sus horarios. La [red de Aena](https://www.aena.es/es/pasajeros/nuestros-aeropuertos.html) sirve para identificar aeropuertos de referencia, no sus conexiones operativas.

## Simulación determinista, versión `capital-travel-v1`

No se sortean números: el mismo conjunto de coordenadas y parámetros produce los mismos resultados. `d` es la distancia ortodrómica (Haversine, radio terrestre 6.371 km) entre puntos urbanos. No es distancia por carretera. El tiempo total se redondea al múltiplo de cinco minutos más cercano, con mínimo cinco cuando hay viaje.

| Medio | Fórmula en minutos y supuestos editoriales |
| --- | --- |
| Coche | `conducción = d × 1,25 / 85 × 60`; total = conducción + 20 de circulación urbana + 15 por cada bloque completo de 120 minutos de conducción. |
| Tren | `d × 1,20 / 120 × 60 + 40` para acceso/espera; añadir 30 por transbordo hipotético si `d > 300 km`. No distingue AVE ni red convencional, ni demuestra servicio directo. |
| Avión | Accesos terrestres + 45 por cada terminal + 90 de antelación/seguridad + 30 de llegada + `distancia aérea modelada / 650 × 60` + 30 por tramo de vuelo + 90 si hay escala. |

Los factores de rodeo, velocidades y suplementos son decisiones de simulación, **sin calibración estadística**. No incluyen fecha, tráfico, meteorología, horarios de salida, precios ni retrasos. Los tiempos son simétricos; la realidad puede ser distinta según el sentido.

Para avión se usa un conjunto explícito de aeropuertos de referencia: ALC, PMI, BCN, LCG, MAD, AGP, OVD, LPA, TFN, SDR, SVQ, VLC, BIO, ZAZ y MLN. Se asigna el de menor distancia entre capitales de referencia dentro de la misma masa terrestre, sin cruzar el mar en el acceso. Es un subconjunto editorial, no el catálogo completo de aeropuertos. Las coordenadas de la capital asociada aproximan su posición; los 45 minutos por terminal compensan de manera genérica el acceso urbano. Para alcanzar otra capital de referencia se añade el trayecto estimado en coche; no se añade un viaje en coche cuando origen y capital del aeropuerto coinciden.

Si uno de los aeropuertos es MAD se simula un tramo; en otro caso se simulan dos vía Madrid y una escala de 90 minutos. **No se afirma que esos vuelos o conexiones existan**. No se optimiza el itinerario ni se incorpora frecuencia: son escenarios hipotéticos puerta urbana a puerta urbana. Para Canarias–Canarias también se mantiene este supuesto conservador, aunque pueda haber alternativas directas mucho más rápidas.

## Estados y datos ausentes

- `simulated_unverified`: duración positiva simulada; disponibilidad del servicio sin verificar.
- `same_capital`: cero minutos, sin desplazamiento; en avión no significa vuelo de cero minutos.
- `requires_sea_or_border`: coche/tren fuera de la península, sin modelar ferris o cruces internacionales; minutos `NULL`.
- `no_air_leg`: ambos extremos comparten aeropuerto de referencia; minutos `NULL`, no se inventa un vuelo circular. No implica que sea imposible usar otro aeropuerto.
- `air_connection_unmodeled`: Ceuta no tiene aeropuerto de avión en este modelo. Su [helipuerto](https://www.aena.es/es/ceuta/conocenos/presentacion.html) queda fuera del modo solicitado; minutos `NULL`.

La falta de un tiempo no equivale a cero ni demuestra imposibilidad de viajar por una combinación de medios.

## Persistencia y reproducción

- `degree_province_capitals`: 52 capitales, puntos geográficos, masa terrestre, códigos municipales y fuente fechada.
- `degree_travel_models`: versión, naturaleza sintética, año de escenario, parámetros, fórmulas, fuentes y limitaciones.
- `degree_capital_travel_times`: versión, origen, destino, medio, estado, minutos anulables, distancia recta y componentes del escenario (aeropuertos, acceso, escala, distancia modelada).

Son `52 × 52 × 3 = 8.112` filas por versión; 156 son los tres medios sin desplazamiento dentro de cada capital. La clave primaria evita duplicados; claves externas y comprobaciones impiden duraciones negativas, ceros entre capitales distintas y sustituir un dato ausente por cero.

Carga comprobada en la BBDD: 6.678 tiempos positivos simulados, 156 entradas sin desplazamiento y 1.278 tiempos `NULL` con motivo (980 requieren mar/frontera, 196 comparten aeropuerto y 102 implican Ceuta). Segunda ejecución: cero inserciones y 8.112 filas conservadas. Las seis pruebas unitarias, trece comprobaciones SQL aisladas, ESLint y TypeScript pasan.

Migración generada con Drizzle: `0013_degree-capital-travel.sql`. Las tablas son específicas de Carreras y no modifican entidades del catálogo, alumnos ni otros módulos.

Desde la raíz del proyecto:

```powershell
node scripts/capital-travel.mjs          # Validar y previsualizar, sin conexión a la BBDD
node scripts/capital-travel.mjs --apply  # Cargar en transacción; repetir conserva la versión existente
node --test scripts/test-capital-travel.mjs
node scripts/test-capital-travel-db.mjs  # Esquema temporal aislado, termina con rollback
```

El cargador usa `apps/web/.env.local`, lotes de 250 filas en una transacción y no borra ni sobrescribe otras versiones. Rechaza referencias o parámetros de una versión existente que no coincidan. Las coordenadas se conservan en `data/synthetic/capital-travel-references-v1.json`; `node scripts/fetch-capital-travel-references.mjs` completa referencias faltantes mediante consultas limitadas a una por segundo y guarda el progreso. Para refrescar puntos existentes se requiere revisar y versionar los cambios, no ejecutar una actualización silenciosa.

Consulta de ejemplo para Madrid–Zaragoza:

```sql
SELECT o.capital_name AS origen, d.capital_name AS destino,
       t.mode, t.duration_minutes, t.status, m.data_kind, t.components
FROM degree_capital_travel_times t
JOIN degree_province_capitals o ON o.province_code = t.origin_province_code
JOIN degree_province_capitals d ON d.province_code = t.destination_province_code
JOIN degree_travel_models m ON m.version = t.model_version
WHERE t.model_version = 'capital-travel-v1'
  AND t.origin_province_code = '28' AND t.destination_province_code = '50';
```

La matriz de viabilidad consulta `GET /api/degrees/capital-travel?origin=<provincia>&destination=<provincia>`. Devuelve `{ data: { originCapital, destinationCapital, dataKind: "synthetic", times: [{mode, durationMinutes, status}] } }`; provincias desconocidas devuelven `data: null`, parámetros ausentes/inválidos 400 y error de BBDD 503. Resuelve los nombres alternativos del catálogo y consulta la versión fija `capital-travel-v1`. No crea datos en el cliente.

A la derecha de movilidad aparecen tres cajas verticales (coche, tren, avión), con icono, horas con hasta dos decimales y una raya si no hay tiempo modelado. Se indican naturaleza simulada y capitales; los motivos están accesibles en cada caja. Se cancelan consultas anteriores al cambiar de provincia y no se muestran resultados de otro trayecto mientras carga. En pantallas estrechas se apilan debajo del esquema de movilidad. El formato y los estados ausentes se comprueban con `node --test scripts/test-capital-travel-view.mjs`.

No usar estos valores como itinerarios reales o tiempos entre facultades. Para sustituirlos por datos observados haría falta otro contrato/versionado con fecha de salida, proveedor y disponibilidad comprobada.
