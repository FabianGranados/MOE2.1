-- =====================================================================
-- MOE · Migración 018 · Promociones: tamaño + segmentación por categoría
--
-- Permite que gerencia/dirección decidan:
--   · el tamaño del banner (normal / alta / extra alta) → más protagonismo
--   · en qué categorías del catálogo aparece (vacío = en todas partes)
-- =====================================================================

alter table public.promociones
  add column if not exists tamano text not null default 'normal'
    check (tamano in ('normal', 'alta', 'extra_alta'));

alter table public.promociones
  add column if not exists coleccion_ids uuid[] not null default '{}';
