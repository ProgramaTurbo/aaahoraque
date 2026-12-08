import { kpiDefinitions, formulaVersion, generatorVersion } from "@/lib/degrees/kpi-model";
export async function GET() {
  return Response.json({
    formulaVersion, generatorVersion, indicators: kpiDefinitions,
    dropout: "Salida del estudio de origen tras dos cursos observables consecutivos sin matrícula y sin graduación. Los cambios de titulación se registran como motivo distinto. La tasa se refiere al final de observación; no equivale a una salida definitiva del sistema universitario.",
    onTime: "La cohorte debe alcanzar la duración teórica indicada en la configuración. No se añade el año de margen de otras definiciones de graduación.",
    performance: "Créditos matriculados evaluables = matriculados totales menos reconocidos. Numerador = créditos superados evaluables.",
    employment: "Estado observado a 12 meses de la graduación, con tolerancia de 11 a 13 meses. Se elige la observación más próxima a 12 meses y, en empate, la más reciente. No equivale a afiliación a la Seguridad Social de QEDU.",
    source: "Las simulaciones usan parámetros de escenario explícitos, no estadísticas específicas de centros reales. Las fuentes oficiales se consultan de forma separada.",
    sample: "El tamaño mínimo de muestra se configura en cada ejecución. Sin denominador válido, el valor es null.",
  });
}
