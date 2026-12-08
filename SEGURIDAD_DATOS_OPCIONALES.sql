-- OPCIONAL. NO ejecutar para instalar la revision visual.
-- Solo si se consiguen datos policiales oficiales, comparables y documentados.
-- No altera las tablas originales; no incluye registros inventados.
CREATE TABLE IF NOT EXISTS erasmus_import.delitos_mensuales (
    codigo_ciudad text NOT NULL CHECK (btrim(codigo_ciudad) <> ''),
    mes date NOT NULL CHECK (extract(day FROM mes) = 1),
    -- Identificador de la serie armonizada: misma definicion, tipo de delito,
    -- periodo, cobertura territorial y criterio de registro.
    serie text NOT NULL CHECK (btrim(serie) <> ''),
    delitos integer NOT NULL CHECK (delitos >= 0),
    poblacion integer NOT NULL CHECK (poblacion > 0),
    fuente text NOT NULL CHECK (btrim(fuente) <> ''),
    PRIMARY KEY (codigo_ciudad, mes, serie)
);
-- Conceder lectura al rol de la aplicacion solo si procede y con permiso del equipo.
-- La API ignora esta tabla si no existe; no crea ni modifica datos.
