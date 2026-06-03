-- =====================================================================
-- 019 · Retención en bodega (ruta sin vehículo)
--
-- Permite marcar una remisión como "se queda en bodega": una ruta del
-- día sin vehículo, asociada a una bodega/sede. vehiculo_id ya es
-- nullable; una ruta es de vehículo (vehiculo_id) o de bodega (bodega_id).
-- =====================================================================

alter table public.rutas
  add column if not exists bodega_id uuid references public.bodegas(id) on delete set null;

comment on column public.rutas.bodega_id is
  'Si la ruta representa material que se queda en una bodega/sede (sin vehículo).';
