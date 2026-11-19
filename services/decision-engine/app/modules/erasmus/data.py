
from .schemas import DestinoErasmus
import os
import psycopg2
from psycopg2.extras import RealDictCursor
# Catálogo sintético de destinos Erasmus.
# Los datos son ficticios y se utilizan únicamente para pruebas.

DESTINOS_ERASMUS = [
    DestinoErasmus(
        id=1,
        universidad="Universidade de Coimbra",
        pais="Portugal",
        ciudad="Coímbra",
        idioma_docencia="ingles",
        nivel_idioma_requerido="B2",
        coste_mensual_estimado=750,
        beca_mensual_estimada=300,
        ects_reconocibles=27,
        convenio_activo=True,
        clima="templado",
        tipo_ciudad="mediana",
    ),

    DestinoErasmus(
        id=2,
        universidad="Università di Bologna",
        pais="Italia",
        ciudad="Bolonia",
        idioma_docencia="ingles",
        nivel_idioma_requerido="B2",
        coste_mensual_estimado=1100,
        beca_mensual_estimada=350,
        ects_reconocibles=30,
        convenio_activo=True,
        clima="templado",
        tipo_ciudad="grande",
    ),

    DestinoErasmus(
        id=3,
        universidad="AGH University of Krakow",
        pais="Polonia",
        ciudad="Cracovia",
        idioma_docencia="ingles",
        nivel_idioma_requerido="B1",
        coste_mensual_estimado=650,
        beca_mensual_estimada=300,
        ects_reconocibles=24,
        convenio_activo=True,
        clima="frio",
        tipo_ciudad="grande",
    ),
]


def obtener_destinos() -> list[DestinoErasmus]:
    """Devuelve el catálogo de destinos Erasmus de prueba."""
    return DESTINOS_ERASMUS.copy()




def obtener_centros_unizar() -> list[str]:
    """Centros de UNIZAR presentes en los convenios Erasmus."""

    with psycopg2.connect(os.environ["DATABASE_URL"]) as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT DISTINCT TRIM(centro)
                FROM erasmus_import.agreements
                WHERE centro IS NOT NULL
                  AND TRIM(centro) <> ''
                  AND UPPER(TRIM(in_out)) = 'OUT'
                ORDER BY 1
            """)
            return [fila[0] for fila in cur.fetchall()]


def obtener_convenios_unizar(centro: str) -> list[dict]:
    """Convenios reales de salida para el centro seleccionado."""

    with psycopg2.connect(os.environ["DATABASE_URL"]) as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT
                    curso_academico,
                    universidad_acuerdo AS universidad,
                    pais_universidad_acuerdo AS pais,
                    nombre_idioma_nivel_movilidad AS idioma_requerido,
                    plazas_ofertadas_alumnos AS plazas,
                    centro,
                    nombre_area_estudios_mov AS area_estudios
                FROM erasmus_import.agreements
                WHERE TRIM(centro) = %s
                  AND UPPER(TRIM(in_out)) = 'OUT'
                ORDER BY pais_universidad_acuerdo,
                         universidad_acuerdo
            """, (centro,))

            return [dict(fila) for fila in cur.fetchall()]
