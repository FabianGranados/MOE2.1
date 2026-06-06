-- =====================================================================
-- MOE · Migración 042 · Soporte para autorregistro de clientes
--
-- ADITIVA Y SEGURA: solo agrega columnas nuevas opcionales a public.clientes.
-- No modifica ni borra nada existente. Lo que ya funciona queda intacto.
--
-- Contexto: el cliente podrá crear su propia cuenta desde el portal. Para
-- pre-crear el cliente en contabilidad necesitamos guardar:
--   · dv                          → dígito de verificación del NIT, SEPARADO
--     del número, para que "901473603" y "901473603-9" nunca dupliquen
--     cliente (el número base vive en numero_doc; el DV aquí).
--   · politica_datos_aceptada_en  → sello de tiempo del consentimiento de
--     tratamiento de datos (Habeas Data, Ley 1581 de Colombia).
-- =====================================================================

alter table public.clientes
  add column if not exists dv text;

alter table public.clientes
  add column if not exists politica_datos_aceptada_en timestamptz;

comment on column public.clientes.dv is
  'Dígito de verificación del NIT (separado de numero_doc). Null para personas naturales.';
comment on column public.clientes.politica_datos_aceptada_en is
  'Fecha/hora en que el cliente aceptó la política de tratamiento de datos (Ley 1581). Null si se creó por otra vía.';
