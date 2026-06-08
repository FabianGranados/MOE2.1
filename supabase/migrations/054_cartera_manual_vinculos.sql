-- =====================================================================
-- MOE · Migración 054 · Cartera manual · vínculo a cliente y comercial
--
-- En "Cuentas por cobrar" el cliente se elige del listado de clientes CON
-- crédito (no texto libre) y el comercial de la lista de comerciales. Para
-- dejar la base de las incidencias de comisiones por mora, guardamos también
-- el id real de cada uno (los campos de texto se mantienen como respaldo
-- denormalizado).
-- =====================================================================

alter table public.cartera_manual
  add column if not exists cliente_id   uuid references public.clientes(id) on delete set null,
  add column if not exists comercial_id uuid references public.usuarios(id) on delete set null;
