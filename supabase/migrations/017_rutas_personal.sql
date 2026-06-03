-- =====================================================================
-- 017 · Personal individual por carro (ruta)
--
-- Permite asignar personas sueltas (además de la cuadrilla) a un carro
-- del día. Se guarda como arreglo de UUIDs que referencian public.personal.
-- Aditivo y seguro: default '{}'.
-- =====================================================================

alter table public.rutas
  add column if not exists personal_ids uuid[] not null default '{}';

comment on column public.rutas.personal_ids is
  'Personas sueltas asignadas al carro (además de la cuadrilla). Referencia a public.personal.id';
