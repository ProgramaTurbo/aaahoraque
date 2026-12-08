# Ubicaciones documentadas para el mapa de Carreras

La búsqueda por nombre al renderizar no garantiza que el resultado pertenezca
a la facultad seleccionada: hay nombres repetidos, sedes múltiples, edificios
compartidos y centros ausentes en el geocodificador. Se sustituye por ubicaciones
documentadas persistidas en PostgreSQL, asociadas al UUID del centro.

## Referencias ficticias en la presentación

Por petición expresa, todos los centros seleccionados tienen una chincheta.
Cuando no hay coordenadas verificadas disponibles, `faculty-map-display.ts`
genera una referencia de demostración estable usando el punto provincial ya
existente en `spain-provinces.json`; no inventa una calle ni afirma la ubicación
real de la facultad. Si la provincia no se identifica, usa una referencia en
España y lo dice expresamente. Conserva el color del grado, añade «!» y borde
discontinuo, y muestra «Dirección ficticia» en el bocadillo y la tarjeta.

Estas referencias son solo de presentación: no se insertan en
`degree_center_locations`, no reciben fuentes oficiales, no ofrecen un enlace
de navegación y no aumentan el recuento de centros documentados. Se muestran
también durante la carga o ante un error de consulta, y se sustituyen por la
ubicación verificada cuando llega. El requisito anterior de omitir del mapa
los centros pendientes queda sustituido por esta presentación identificada;
los controles de calidad para publicar una ubicación verificada se conservan.

Se han añadido también tres ubicaciones de campus de Bilbao para centros de
Deusto con dirección RUCT Avenida de las Universidades, 24. La fuente es el
[enlace Google Maps publicado por DeustoTech](https://deustotech.deusto.es/contacto/),
usando las coordenadas del lugar (`!3d`/`!4d`), no el centro de la cámara del mapa.

## Carga de datos

Desde la raíz del proyecto, con Node 24, dependencias instaladas y el túnel de
PostgreSQL activo (`DATABASE_URL` en `apps/web/.env.local`):

```powershell
# Consultar y descargar fuentes; no modifica la BBDD.
node scripts/degree-locations.mjs import-official --report data/locations-import-review.json

# Importar las coincidencias documentadas, en una transacción.
node scripts/degree-locations.mjs import-official --apply --report data/locations-import-review.json

# Comprobar la cobertura real por centro y universidad.
node scripts/degree-locations.mjs coverage --report data/locations-coverage.json

# Resolver direcciones registradas pendientes contra portales exactos del IGN.
# Sin --apply solo revisa; con --apply confirma cada centro inmediatamente.
node scripts/resolve-degree-locations.mjs --apply

# Facultades identificadas expresamente como centros universitarios por IGN.
node scripts/resolve-degree-locations.mjs --named-centers --apply

# Campus nombrados expresamente en la dirección RUCT del centro.
node scripts/resolve-degree-locations.mjs --named-campuses --apply

# Clasificar lo que sigue pendiente, sin modificar la BBDD.
node scripts/audit-degree-locations.mjs

# Incorporar una lista revisada de centros concretos.
node scripts/degree-locations.mjs import-reviewed --file data/locations/reviewed-locations.json --apply
node scripts/degree-locations.mjs import-reviewed --file data/locations/reviewed-campus-locations.json --apply
```

La tabla se crea mediante el procedimiento de migraciones de Drizzle; no se usa
`drizzle-kit push`. En el entorno de trabajo se ha aplicado exclusivamente 0011,
tras comprobar que era la única migración pendiente. El importador no altera
las titulaciones, las ofertas, los alumnos ni los KPI.

## Cómo completar los pendientes

El cruce automático adicional usa la exportación nacional del RUCT y confirma
cada dirección en su ficha individual antes de incorporar un portal de
IGN/CartoCiudad. Exige coincidencia de vía, número, código postal, municipio y
provincia, y una posición única. No convierte direcciones sin número, kilómetros,
rangos o campus genéricos en ubicaciones de facultades. Las búsquedas se espacian
y se conservan en caché local durante siete días. Si se interrumpe el proceso,
los centros ya confirmados quedan guardados y se omiten al volver a ejecutarlo.

Excepción postal documentada: `xx071` es un código de correspondencia de
organismos oficiales, no una zona geográfica. En ese caso no se filtra la
búsqueda por ese código; se exige la misma provincia postal y se conservan todas
las comprobaciones de municipio, vía/número o identidad del centro y unicidad.
El informe conserva ambos códigos. Referencia: Ministerio de Asuntos Económicos,
[Análisis y evaluación de alternativas al sistema actual de mapas de cobertura](https://avancedigital.mineco.gob.es/banda-ancha/cobertura/Documents/Analisis-evaluacion-alternativas-mapas-cobertura.pdf),
apartado sobre composición del código postal. Los campus, al ser referencias de
un recinto y no de un portal, se vinculan por nombre, municipio y provincia,
sin exigir que el punto representativo tenga el mismo código de correspondencia.

El modo `--named-centers` acepta únicamente topónimos IGN de tipo «Centro
docente universitario», con denominación académica equivalente, municipio y
provincia coincidentes, código postal coincidente cuando está registrado y una
única posición. Si otra universidad registra una facultad con ese mismo nombre
en el municipio, la coincidencia no basta para decidir la afiliación. Se admiten
traducciones de terminología académica de un vocabulario controlado y sufijos
de localidad explícita; no similitud aproximada ni eliminación de áreas.

`--named-campuses` exige que la dirección RUCT nombre un campus concreto y que
el IGN identifique inequívocamente ese mismo campus. Se guarda como `campus`,
con la limitación visible en el mapa. «Campus Universitario, s/n» no identifica
un campus concreto. Los tres modos confirman también los datos en la ficha RUCT.
Los informes de cada modo se conservan por separado (`registry`, `named` y
`campus`), indicando candidatos, revisados, errores y si terminó el recorrido.

`data/locations-pending-review.json` clasifica los pendientes y conserva la ficha
RUCT identificada cuando existe. Distingue identidad sin confirmar, dirección
que requiere revisión, portal sin coincidencia exacta y varias sedes documentadas.
El informe del resolvedor corresponde a su última ejecución; la cobertura de la
BBDD se obtiene siempre con `coverage`. `import-official --cached` permite volver
a cruzar las descargas normalizadas sin solicitarlas de nuevo.

`data/locations-coverage.json` enumera los UUID, nombres, universidades y
provincias que siguen sin posición. Para cada uno se necesita una dirección
institucional y coordenadas del edificio o del campus identificado. Si hay
varias sedes y el catálogo no permite decidir cuál corresponde a la oferta,
el centro permanece pendiente. Una sede central universitaria no basta para
localizar todas sus facultades.

El JSON revisado acepta esta estructura (el UUID debe existir y coincidir con
los nombres y la provincia exactos del informe). Sustituir todos los marcadores
de ejemplo por información comprobada; `null` no se importa como cero:

```json
[
  {
    "centerId": "UUID_DEL_CENTRO",
    "university": "NOMBRE_DEL_CATALOGO",
    "center": "NOMBRE_DEL_CATALOGO",
    "province": "PROVINCIA_DEL_CATALOGO",
    "latitude": null,
    "longitude": null,
    "precision": "faculty",
    "locationName": "EDIFICIO_O_CAMPUS",
    "address": "DIRECCION_COMPROBADA",
    "sourceName": "UNIVERSIDAD_O_ORGANISMO",
    "sourceUrl": "https://FUENTE_INSTITUCIONAL",
    "verificationMethod": "manual_review"
  }
]
```

`campus` se usa solo cuando se conoce el campus de ese centro y se muestra la
limitación en la web. El importador valida coordenadas, procedencia y pertenencia
al catálogo; no puede verificar automáticamente la veracidad de una revisión
manual: esa comprobación documental debe hacerse antes de cargar el JSON.
El fichero versionado contiene la ubicación del campus de Ciencias de la Salud
de la UFV revisada anteriormente. Las otras dos correspondencias antiguas se
sustituyen por datos oficiales de las universidades cuando están disponibles.

## Fuentes y trazabilidad

- [UniversiDATA](https://www.universidata.es/): último CSV publicado de centros
  de UAM, UCM, URJC, Huelva y Valladolid. Se conservan solo centros activos con
  coordenadas válidas, vinculados por universidad, centro/código y provincia INE.
  [Condiciones de reutilización](https://www.universidata.es/licencia-universidata).
- [IECA/DERA](https://www.juntadeandalucia.es/institutodeestadisticaycartografia/dega/datos-espaciales-de-referencia-de-andalucia-dera/descarga-de-informacion):
  capa `T12_07_Facultad`, CRS ETRS89/UTM 30 convertido a WGS84 con Proj4. Se omiten
  registros cuyo nombre y afiliación universitaria publicados se contradicen.
- [Principado de Asturias](https://sig.asturias.es/servicios/rest/services/Visor/Educacion/MapServer/2): centros universitarios con posiciones WGS84.
- [Ayuntamiento de Madrid](https://datos.madrid.es/egob/catalogo/203166-0-universidades-educacion.json):
  se usan solo los registros que identifican expresamente universidad y centro.
- [Ayuntamiento de Zaragoza](https://www.zaragoza.es/sede/servicio/equipamiento/basic/universitaria.json?srsname=wgs84&rows=100):
  se exige afiliación explícita por el dominio institucional del centro.
- [Universidad de Extremadura](https://opendata.unex.es/getData?dataset=ou:Centro&format=geojson&geojson=Point)
  y [Universidad de Cantabria](https://datos.unican.es/gobierno/92/listado-de-centros.csv): directorios institucionales con coordenadas.
- [Generalitat de Catalunya](https://analisi.transparenciacatalunya.cat/resource/8gmd-gz7i.json):
  equipamientos docentes universitarios, universidad vinculada por código MEC,
  terminología bilingüe controlada y dirección RUCT contrastada cuando procede.
- [Ayuntamiento de Salamanca](https://ide.aytosalamanca.es/geoserver/ide_salamanca_callejero/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=ide_salamanca_callejero%3Agemdig_dot_10_cuni_puntos&outputFormat=application%2Fjson&srsName=EPSG%3A4326):
  puntos de centros con institución explícita.
- [Concello de Vigo](https://datos.vigo.org/data/educacion/centros-uvigo.geojson):
  centros con afiliación corroborada por su dominio institucional UVigo.
- [USC, Museo Virtual](https://museovirtual.usc.gal/es/localizacion): posiciones
  de facultades y escuelas, separadas por los grupos Santiago y Lugo del editor.
- [Nomecalles, Instituto de Estadística de Madrid](https://www.arcgis.com/home/item.html?id=f2ab5f8e45de42b6bc01ec4de6691908):
  directorio redistribuido por Esri España con universidad, centro y municipio
  explícitos. Se conserva esa procedencia y la prioridad de las fuentes primarias.
- [GeoEuskadi, directorio de universidades](https://www.geo.euskadi.eus/geoeuskadi/rest/services/DGSGIS/WMS_DGSGIS/MapServer/73):
  denominación académica contrastada con RUCT, municipio/provincia del punto
  contrastados con IGN y una sola identidad RUCT resultante; no se atribuyen
  facultades homónimas a una universidad por proximidad.
- [UCAM, Campus de los Jerónimos](https://www.ucam.edu/universidad/campus-jeronimos):
  para los centros cuyo RUCT señala ese campus se usa el punto Secretaría de su
  mapa institucional enlazado, con precisión de campus. El JSON revisado conserva
  los enlaces RUCT y KML de la revisión. No se asigna a otras sedes de la UCAM.
- [UAX Mare Nostrum](https://www.uax.com/malaga): campus Camino de la Térmica,
  90, con portal exacto IGN y las tres facultades identificadas en el
  [Decreto 154/2025](https://www.juntadeandalucia.es/boja/2025/189/2).
- [EUNEIZ](https://www.euneiz.com/informate/): sus dos facultades y dirección
  de campus se contrastan con el punto de universidad de GeoEuskadi.
- CEU Fernando III: las cuatro facultades registran en RUCT la misma dirección
  de Bormujos que el punto DERA de esa universidad. Se usa con precisión de campus.
- [RUCT](https://www.educacion.gob.es/ruct/home) e
  [IGN/CartoCiudad](https://www.cartociudad.es/web/portal/directorio-de-servicios/geoprocesamiento):
  dirección registrada y portal exacto, respectivamente; nunca el primer resultado aproximado.

Las descargas y metadatos de extracción se conservan en `data/locations`.
Los binarios grandes reproducibles se ignoran en Git. Una fuente oficial puede
contener errores o estar desactualizada: la verificación indica procedencia y
vinculación, no una garantía topográfica absoluta. El informe de cobertura se
consulta tras cada carga; no se presenta la importación parcial como completa.
Los alias institucionales bilingües son equivalencias concretas, coherentes
con `data/mappings/qedu_istac_aliases.csv`; no se traducen nombres propios
arbitrariamente. La universidad Demo del catálogo sintético no tiene una
ubicación física que se pueda investigar y queda identificada como tal en la auditoría.
Campanillas se reconoce como distrito de Málaga exclusivamente en esa provincia,
según el [directorio municipal](https://www.malaga.eu/la-ciudad/juntas-municipales-de-distrito/junta-de-distrito-9-campanillas/index.html?idUnidad=388),
para no confundir el campo de localidad RUCT con el municipio que devuelve IGN.

## Verificación

```powershell
node --test scripts/test-degree-locations.mjs
node --test scripts/test-degree-location-registry.mjs scripts/test-degree-faculty-map.mjs
node --test scripts/test-degree-location-additional-sources.mjs
node --test scripts/test-degree-location-display.mjs
node scripts/test-degree-location-display-catalog.mjs
node scripts/test-degree-locations-db.mjs
```

Incluye CSV, vacíos frente a cero, coordenadas inválidas, afiliación/provincia,
centros con varias sedes, prioridad de fuente y conversión de coordenadas.
Las pruebas SQL comprueban PK/FK/constraints y lectura del mapa sin peticiones
externas. Sus datos temporales se revierten al finalizar.
