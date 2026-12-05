export const livingCostComponents = ["housingMonthly", "foodMonthly", "utilitiesInternetMonthly", "transportMonthly", "personalLeisureMonthly", "contingencyMonthly"];
export function livingCostRows(dataset) {
  if (dataset.dataKind !== "synthetic" || dataset.countryCode !== "ES" || dataset.currency !== "EUR"
    || !Number.isInteger(dataset.referenceYear) || dataset.referenceYear < 2000 || dataset.referenceYear > 2100
    || !dataset.scenario || !dataset.simulationVersion || !dataset.assumptions || !dataset.sourceName) throw Error("Metadatos de simulación no válidos.");
  if (!Array.isArray(dataset.provinces) || dataset.provinces.length !== 52) throw Error("La carga debe incluir las 50 provincias y las dos ciudades autónomas.");
  const expected = new Set(Array.from({ length: 52 }, (_, i) => String(i + 1).padStart(2, "0")));
  return dataset.provinces.map(p => {
    if (!expected.delete(p.provinceCode) || typeof p.provinceName !== "string" || !p.provinceName.trim()) throw Error("Código provincial ausente, repetido o inválido.");
    for (const component of livingCostComponents) {
      const value = p[component];
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 10000 || Number(value.toFixed(2)) !== value) throw Error("Importe mensual no válido: " + component);
    }
    return { country_code: dataset.countryCode, province_code: p.provinceCode, province_name: p.provinceName,
      reference_year: dataset.referenceYear, scenario: dataset.scenario, simulation_version: dataset.simulationVersion,
      data_kind: dataset.dataKind, currency: dataset.currency, housing_monthly: p.housingMonthly.toFixed(2), food_monthly: p.foodMonthly.toFixed(2),
      utilities_internet_monthly: p.utilitiesInternetMonthly.toFixed(2), transport_monthly: p.transportMonthly.toFixed(2),
      personal_leisure_monthly: p.personalLeisureMonthly.toFixed(2), contingency_monthly: p.contingencyMonthly.toFixed(2),
      source_name: dataset.sourceName, assumptions: dataset.assumptions };
  });
}
export async function insertLivingCosts(database, rows) {
  // Only insert this version's synthetic scenario; preserve any existing values.
  return database`INSERT INTO degree_province_living_costs ${database(rows)} ON CONFLICT(country_code,province_code,reference_year,scenario,simulation_version) DO NOTHING RETURNING province_code`;
}
