-- Tablas independientes. No se modifican las cuentas ni el catálogo compartido.
BEGIN;
CREATE TABLE IF NOT EXISTS public.erasmus_perfiles (
  usuario_id text PRIMARY KEY,
  preferencias jsonb,
  ultima_comparacion jsonb,
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CHECK (preferencias IS NULL OR jsonb_typeof(preferencias) = 'object'),
  CHECK (ultima_comparacion IS NULL OR jsonb_typeof(ultima_comparacion) = 'object')
);
CREATE TABLE IF NOT EXISTS public.erasmus_favoritos (
  usuario_id text NOT NULL,
  universidad text NOT NULL,
  pais text NOT NULL,
  ciudad text,
  guardado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, universidad, pais)
);
COMMIT;
