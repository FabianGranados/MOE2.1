-- =====================================================================
-- 031_remision_recoge_en_sede.sql
--   Marca en la remisión que el cliente recoge en sede (sin entrega a
--   domicilio). Lo activa el comercial; logística la asigna a una bodega
--   en el tablero de programación.
-- =====================================================================

alter table public.remisiones
  add column if not exists entrega_en_sede boolean not null default false;

-- =====================================================================
-- Validación:
--   select id, numero, entrega_en_sede from public.remisiones limit 5;
-- =====================================================================
