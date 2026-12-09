export type DestinoPublico = {
  universidad: string;
  pais: string;
  ciudad: string | null;
  idioma: string | null;
  nivelRequerido: string;
  plazasNumericas: number | null;
  costeMensualEur: number | null;
  convenioSimulado: boolean;
};

/** Lista blanca: no salen datos detallados aunque se añadan campos nuevos al DSS. */
export function vistaPublica(destino: DestinoPublico): DestinoPublico {
  return {
    universidad: destino.universidad,
    pais: destino.pais,
    ciudad: destino.ciudad,
    idioma: destino.idioma,
    nivelRequerido: destino.nivelRequerido,
    plazasNumericas: destino.plazasNumericas,
    costeMensualEur: destino.costeMensualEur,
    convenioSimulado: destino.convenioSimulado,
  };
}
