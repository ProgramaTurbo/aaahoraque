# AAAhoraQue — Contratos API compartidos

Estado: versión inicial.
Responsabilidad: arquitectura común del equipo A³.

## 1. Principios de integración

- Los tres módulos reutilizan el catálogo académico común.
- Next.js gestiona las rutas API y el acceso a PostgreSQL.
- Drizzle ORM centraliza las operaciones de persistencia.
- FastAPI ejecuta los algoritmos de ayuda a la decisión.
- El navegador nunca se conecta directamente a PostgreSQL.
- Los módulos no deben duplicar entidades académicas compartidas.
- Los endpoints documentados como pendientes no deben suponerse disponibles.

Los identificadores internos del catálogo son UUID.

Los códigos académicos oficiales y los nombres no sustituyen
a los identificadores internos.

## 2. Convención general de respuestas

Los endpoints actuales del catálogo utilizan esta envoltura:

{
  "status": "ok",
  "count": 0,
  "data": []
}

status: indica el resultado de la operación.

count: representa el número de elementos del array data.
Su significado concreto depende del endpoint.

data: contiene los resultados solicitados.

No debe interpretarse count como el número total de registros
de la base de datos ni como un contador de paginación.

## 3. Catálogo relacional plano

GET /api/catalog/offerings

Estado: IMPLEMENTADO.

Devuelve una fila por cada combinación de oferta,
plan y asignatura obtenida mediante la consulta relacional.

Campos:

- offeringId
- modality
- universityId
- universityName
- centerId
- centerName
- degreeId
- degreeName
- academicLevel
- planId
- planName
- planCode
- totalEcts
- subjectId
- subjectName
- subjectCode
- subjectEcts

Las propiedades procedentes de relaciones opcionales pueden
contener null.

Los valores numeric de PostgreSQL llegan como cadenas decimales
en esta respuesta.

Actualmente count representa el número de filas relacionales,
NO el número de titulaciones diferentes.

Este endpoint se conserva para desarrollo y compatibilidad.

Implementación:
apps/web/src/app/api/catalog/offerings/route.ts

Consulta reutilizable:
apps/web/src/lib/catalog/queries.ts

## 4. Catálogo jerárquico

GET /api/catalog/offerings/structured

Estado: IMPLEMENTADO Y VALIDADO.

Organiza las filas relacionales en ofertas académicas,
evitando repetir universidades, titulaciones y planes.

Ejemplo abreviado de respuesta:

{
  "status": "ok",
  "count": 1,
  "data": [
    {
      "id": "40000000-0000-4000-8000-000000000001",
      "modality": "on_site",
      "university": {
        "id": "10000000-0000-4000-8000-000000000001",
        "name": "Universidad Demo AAAhoraQue"
      },
      "center": {
        "id": "20000000-0000-4000-8000-000000000001",
        "name": "Escuela Demo de Ingeniería"
      },
      "degree": {
        "id": "30000000-0000-4000-8000-000000000001",
        "name": "Grado Demo en Ingeniería Informática",
        "academicLevel": "bachelor"
      },
      "plans": [
        {
          "id": "50000000-0000-4000-8000-000000000001",
          "code": "DEMO-2026",
          "name": "Plan de estudios de demostración 2026",
          "totalEcts": 240,
          "subjects": [
            {
              "id": "60000000-0000-4000-8000-000000000001",
              "code": "DEMO-IA",
              "name": "Inteligencia Artificial",
              "ects": 6
            }
          ]
        }
      ]
    }
  ]
}

Este ejemplo está abreviado. La base DEMO contiene tres asignaturas.

Los ECTS se convierten a number en esta representación.

center puede ser null.

Una oferta puede tener un array plans vacío.

Un plan puede tener un array subjects vacío.

count representa el número de ofertas académicas distintas
incluidas en data.

Implementación:
apps/web/src/app/api/catalog/offerings/structured/route.ts

Servicio reutilizable:
apps/web/src/lib/catalog/structured.ts

Tipo TypeScript exportado:
CatalogOffering

## 5. Diagnóstico de base de datos

GET /api/health/db

Estado: IMPLEMENTADO.

Es una ruta de diagnóstico del entorno de desarrollo.
No forma parte de las funcionalidades académicas del estudiante.

## 6. Motor de decisión de asignaturas

El motor FastAPI tiene actualmente estas rutas:

GET /health

POST /subjects/analyze

POST /subjects/scenario

Sus modelos de entrada y salida se definen en:

services/decision-engine/app/modules/subjects/

La API del catálogo y el motor de asignaturas todavía no están
integrados de extremo a extremo: no debe suponerse que pasar
un UUID del catálogo basta para ejecutar automáticamente el análisis.

Los contratos compartidos para traducir entidades persistentes
a entradas del motor se definirán separadamente.

## 7. Endpoints previstos, todavía no implementados

Pendiente:

- Consulta individual de una universidad por UUID.
- Consulta individual de una oferta por UUID.
- Consulta de planes de una oferta.
- Consulta de asignaturas de un plan.
- Operaciones persistentes sobre perfiles de estudiantes.
- Sesiones y resultados de decisión.
- Integración del catálogo con FastAPI.

No utilizar estas rutas en código funcional hasta acordar
e implementar sus contratos.

## 8. Normas para los módulos

Alejandra:
reutilizar degrees, universities y degree_offerings.

Ángela:
reutilizar universities e identificadores académicos comunes.

Alejandro:
reutilizar study_plans, subjects y sus identificadores.

Los módulos pueden necesitar consultas específicas, pero deben
ampliar la capa común de catálogo en lugar de crear otra conexión
independiente o copiar sus entidades.

Los cambios en API compartidas deberán coordinarse para evitar
romper a los demás módulos.

## KPI académicos y laborales de Carreras (implementado)

Para la comparativa de las tres titulaciones en la provincia seleccionada,
las tarjetas y todos los gráficos consultan exclusivamente las ofertas elegidas
en los tres desplegables de centro. Al cambiar una selección, se invalida la
consulta anterior y se recargan los valores de la nueva oferta. El guardado
conserva esa misma selección. Las comparativas antiguas también filtran su
snapshot a sus ofertas seleccionadas al mostrarse.

`GET /api/degrees/kpis?offerings=<UUID>&offerings=<UUID>&source=synthetic&year=2020`
acepta entre 1 y 200 UUID de ofertas y exige año. Devuelve `referenceYear`,
`source`, `snapshots` de la cohorte solicitada, `history` e `historyTruncated`.
El histórico se limita a 20.000 registros por consulta; los snapshots de
comparación se consultan por separado y no sufren ese truncamiento.
El cliente divide las peticiones en grupos de 50 para limitar la longitud de URL.
No se calculan medias entre centros: cada barra mantiene su oferta concreta;
las filas se agrupan por la pareja de UUID de universidad y centro (si falta
centro, cada oferta permanece separada) y los colores por UUID de titulación,
con el mismo orden que las tres recomendaciones, también en las evoluciones.

`GET /api/degrees/kpis?offering=<UUID>&source=synthetic&year=2016&page=1`
consulta agregados publicados de una oferta concreta. Fuente `synthetic` u
`official`, nunca mezcladas. Devuelve los cinco snapshots, cohortes disponibles,
comparativa paginada de ofertas de la misma titulación e histórico con población
y período explícitos. Los valores ausentes son `null` con estado y motivo.

`GET /api/degrees/kpis/methodology` devuelve definiciones y versiones.
No existen operaciones públicas de generación ni recálculo: se realizan por CLI.

Contrato, fórmulas y operación:
[KPI académicos y laborales](../decisions/degrees-academic-kpis.md).
Implementación: `apps/web/src/lib/degrees/kpi-repository.ts`.

## 9. Datos de demostración

### Respuestas del formulario de orientación

`saveOrientationAnswers` es una Server Action que exige sesión verificada.
Recibe `{profile, step, completed, isRandomProfile}` (máximo 64 KiB), normaliza
el contrato existente y guarda solo las respuestas reconocidas, con versión
del cálculo asignada en servidor. Valida las condiciones del formulario al
marcarlo completado; un borrador puede conservar campos pendientes de corregir.
Actualiza únicamente la fila del usuario de la sesión. No guarda indicadores,
ranking ni modifica las comparativas ya guardadas. Devuelve `{savedAt}` o
`{error, needsLogin?}`.

Mi perfil → Carreras y `/panel/careers#orientation` permiten consultar la copia
guardada. `/degrees/saved-orientation?mode=test|results` recupera únicamente la
del usuario autenticado y restaura el contrato existente de sesión del test.
Un borrador vuelve al paso guardado; los resultados solo se abren si el test
está completo. «Salir del test» elimina únicamente el borrador local; la copia
de la cuenta solo se sustituye con un nuevo guardado explícito. Los perfiles
aleatorios conservan su indicación de prueba.

### Ubicación de las facultades seleccionadas

GET /api/degrees/faculty-locations acepta entre uno y tres parámetros offering
(UUID). Obtiene el academic_center_id de cada oferta y consulta únicamente
la tabla degree_center_locations. Devuelve data con offeringId, location y
status (found o not_found); no consulta geocodificadores externos. Una oferta
sin ubicación verificada conserva location nulo, sin sustituirla por la sede
universitaria ni por la capital de provincia. Las respuestas no se cachean en
el navegador para reflejar las importaciones del catálogo.

La ubicación incluye coordenadas WGS84, nombre, dirección/municipio disponible,
precisión faculty|campus, enlace cartográfico, fuente y fecha de extracción.
El mapa conserva los colores de las tres ofertas y las chinchetas en abanico
si comparten posición. Una posición de campus se etiqueta explícitamente y
no se presenta como el edificio exacto. Las coordenadas se consultan en vivo;
no alteran los snapshots de KPI guardados.

La presentación del mapa completa cada oferta sin ubicación consultable con un
punto de demostración de la provincia (`precision: fictional` exclusivamente
en cliente). Lo identifica con «!», borde discontinuo y «Dirección ficticia» en
la chincheta, su bocadillo y la tarjeta. No muestra enlaces de navegación ni una
fuente institucional para esos puntos. También funciona mientras carga la API
o si falla; una respuesta verificada sustituye automáticamente la referencia.
No modifica la respuesta `not_found`, la tabla de coordenadas verificadas ni los
KPI. El informe de cobertura sigue contando solo ubicaciones documentadas.

La importación administrativa se realiza con scripts/degree-locations.mjs.
Usa datos publicados por universidades (UniversiDATA), IECA/DERA, Principado
de Asturias, Generalitat de Catalunya, Extremadura, Cantabria y ayuntamientos
de Madrid, Zaragoza y Salamanca, además de los directorios de Vigo y USC y los
datos Nomecalles de Madrid redistribuidos por Esri España. Exige coincidencia de
universidad, centro/código y provincia. Los puntos GeoEuskadi sin afiliación
explícita se contrastan con una única identidad RUCT y con el municipio y la
provincia obtenidos del IGN. Si hay varias posiciones inequívocamente
distintas en la misma fuente prioritaria, no elige una automáticamente.
Las coordenadas oficiales de la universidad tienen prioridad frente a un
directorio regional. Las ubicaciones revisadas manualmente se protegen frente
a la sustitución automática por una importación general.

scripts/resolve-degree-locations.mjs completa centros pendientes mediante
direcciones RUCT confirmadas en su ficha y portales IGN/CartoCiudad con vía,
número, código postal, municipio y provincia exactos. Rechaza resultados
aproximados o ambiguos y confirma cada centro por separado para poder reanudar.
Los códigos `xx071`, reservados para correspondencia oficial, se contrastan con
la provincia postal y el resto de datos exactos, sin exigir que el punto físico
use ese código institucional. Se documentan ambos códigos en el informe.
scripts/audit-degree-locations.mjs clasifica los casos aún pendientes sin escribir
en la base de datos. Estos procesos administrativos no se ejecutan al abrir el mapa.

El resolvedor también admite topónimos IGN de tipo centro docente universitario
por identidad y localidad exactas, descartando homónimos de otras universidades
en el mismo municipio. Un campus solo se admite si está nombrado expresamente
en el RUCT y en el punto IGN coincidente, con precisión `campus`. Los edificios
de un mapa institucional revisado pueden servir como referencia de ese campus,
conservando la asociación documental del centro, sin afirmar precisión de facultad.

Cada extracción conserva fuente, fecha y SHA-256 en data/locations. Los puntos
DERA se convierten de EPSG:25830 a WGS84 con Proj4, sin promediar posiciones.
El mapa atribuye los datos, su fecha y el tratamiento realizado. La cobertura
real por centro/universidad se exporta a data/locations-coverage.json; no se
promete cobertura completa mientras existan centros pendientes. No se asignan
coordenadas sintéticas para rellenar huecos.

### Datos de Carreras editables desde Mi perfil

En `/panel`, para el área Carreras, «Mis datos para elegir carrera» permite
editar formación, movilidad y condiciones/prioridades en tres bloques
siempre visibles. Reutiliza `CareerPreferenceFields` con los pasos 4–6 del test;
no se mantienen formularios duplicados con reglas distintas.

La Server Action `saveCareerPreferences` exige sesión y acepta únicamente
los campos definidos en `careerPreferenceKeys`; no acepta propietario,
intereses, respuestas A/B ni estado/paso del test. Valida notas, presupuesto,
duración, pesos, longitudes y coherencia de las condiciones. Reutiliza la fila
del usuario en `degree_orientation_profiles`: actualiza atómicamente solo los
campos editables dentro de `answers.profile`, conservando las respuestas
vocacionales, el paso, el estado completado y el indicador de simulación. Para
un usuario sin fila crea un perfil sin respuestas vocacionales, en el paso 1.
No modifica comparativas ni requiere tablas o migraciones nuevas.

`/degrees/personalized-test` obtiene exclusivamente los campos editables de la
cuenta autenticada. Se usan como valores iniciales cuando no existe borrador
ni test completado en la sesión local; un test en curso tiene prioridad y no
se sobrescribe al renderizar o cambiar de paso. Para invitados no se consulta
ningún perfil guardado. Un fallo de lectura se comunica sin bloquear el test.
«Salir del test» sigue limpiando el borrador local: al comenzar otro, las
preguntas vocacionales quedan vacías y estos datos personales se rellenan con
la copia guardada. El guardado del test completo sigue siendo explícito.

### Viabilidad orientativa de las ofertas

La vista personalizada añade «¿Es una opción viable para ti?» en un recuadro
independiente justo antes del guardado, después del mapa de facultades. Sigue exactamente las tres ofertas seleccionadas
y funciona aunque no haya estadísticas publicadas. Recibe el perfil ya usado
por el test, sin solicitudes ni tablas nuevas. La nota de admisión 0–14 se compara
con cada nota QEDU disponible, indicando la diferencia, sin sustituirla por
la nota de acceso 0–10 ni afirmar admisión. Los cupos y vías quedan sin verificar.

El presupuesto del test y de Mi perfil se recoge y guarda en euros al mes,
con `budget_period: "monthly"`. Las respuestas antiguas sin unidad o con unidad
anual se convierten al leerlas (`budget / 12`, redondeado a céntimos), marcándolas
como mensuales para evitar conversiones repetidas. La siguiente escritura conserva
el importe y la unidad mensual en el JSON de respuestas. La comparación usa el
coste de vida mensual simulado de la provincia, no un coste completo de estudiar.
No se introducen estimaciones manuales en esta pantalla ni se modifica el ranking. La movilidad contrasta
provincia, zonas permitidas y exclusiones declaradas, distinguiendo restricciones,
preferencias y datos pendientes; no infiere tiempos de viaje ni posibilidad de mudanza.
No usa las coordenadas ficticias del mapa para estos cálculos.

La presentación es una matriz de semáforo en un recuadro separado del mapa y de
los KPI. Cada celda incluye color y etiqueta textual: verde para coincidencias o
referencias favorables; amarillo para preferencias incumplidas o información que
requiere revisión; rojo para restricciones incumplidas o nota inferior a todas las
referencias históricas; gris para información insuficiente o ausencia de condición.
En acceso se suponen vigentes las notas QEDU para el próximo acceso, con ese
supuesto identificado como simulación en la interfaz. El curso no se muestra ni
condiciona el color. Alcanzar todas las notas da verde, no alcanzar ninguna da
rojo y alcanzar solo algunas da amarillo por incertidumbre sobre vía/cupo.
Sin nota del alumno o sin notas de corte, el resultado es gris. Se compara la
nota exigida bajo ese supuesto, sin garantizar plaza ni otros requisitos.
El presupuesto sigue gris mientras no exista un coste completo:
los importes provinciales sintéticos aún no se consultan desde esta vista.

### Comparativas guardadas

La Server Action `saveDegreeComparison` exige sesión verificada y acepta nombre
(1–100 caracteres), provincia, hasta tres UUID de titulaciones, hasta 200 UUID
de ofertas de esa provincia, una selección por titulación disponible, fuente
`synthetic|official` y cohorte (1950–2150). Valida las relaciones contra catálogo
y consulta los valores publicados en servidor, en una transacción con lectura
repetible. No acepta métricas, nombres de catálogo ni propietario del navegador.
Devuelve `{id}` o `{error, needsLogin?}`; repetir el mismo guardado no duplica
la comparativa. Guarda una copia de los valores, no un enlace a datos variables.

`/panel` incluye Carreras; `/panel/careers?page=1` lista las comparativas privadas
en páginas de 20. `/degrees/saved-comparisons/<UUID>` reutiliza tarjetas y gráficos
con los valores guardados; redirige al login sin sesión y devuelve 404 si el UUID
no existe o pertenece a otra cuenta. No necesita volver a ejecutar el test o el
motor de orientación. El guardado no cambia las preferencias del perfil.

El catálogo inicial procede de:

data/catalog/demo.sql

Contiene datos sintéticos, no información académica oficial.

Sus UUID son identificadores de desarrollo reproducibles.

No deben tratarse como códigos oficiales ni asumirse presentes
en entornos donde no se haya ejecutado el script DEMO.
## Tiempos simulados entre capitales — Carreras

`GET /api/degrees/capital-travel?origin=Madrid&destination=Zaragoza`

Consulta de lectura de la versión `capital-travel-v1`; admite nombres provinciales y sus alias del catálogo. Respuesta: `{ data: { originCapital, destinationCapital, dataKind: "synthetic", times: [{ mode, durationMinutes, status }] } }`. `mode` es `car`, `train` o `plane`; `durationMinutes` conserva `null` cuando el trayecto no está modelado y cero para la misma capital. Los estados y fórmulas se describen en [tiempos entre capitales](../decisions/degrees-capital-travel-times.md). Provincia desconocida: `data: null`; parámetros vacíos o de más de 100 caracteres: 400; fallo de consulta: 503. No requiere sesión, no modifica datos y no representa horarios ni disponibilidad real.
