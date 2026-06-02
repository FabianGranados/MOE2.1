-- =====================================================================
-- 029_cuadrillas.sql · Cuadrillas (jefe + auxiliares) para programación
--
--   · cuadrillas           → equipos fijos de montaje (con su carro)
--   · cuadrilla_miembros    → integrantes (jefe / conductor / auxiliar)
--   · rutas.cuadrilla_id    → la programación de un carro lleva su cuadrilla
--   · relaja el candado de paradas para permitir entrega (montaje) Y
--     recogida (desmontaje) de la misma remisión
-- =====================================================================

-- 1. Cuadrillas (equipos reutilizables)
create table if not exists public.cuadrillas (
  id              uuid primary key default uuid_generate_v4(),
  nombre          text not null,
  vehiculo_id     uuid references public.vehiculos(id) on delete set null,
  activa          boolean not null default true,
  notas           text,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz
);

-- 2. Integrantes de cada cuadrilla (jefe + auxiliares)
create table if not exists public.cuadrilla_miembros (
  id              uuid primary key default uuid_generate_v4(),
  cuadrilla_id    uuid not null references public.cuadrillas(id) on delete cascade,
  nombre          text not null,
  documento       text,
  telefono        text,
  rol             text not null default 'auxiliar'
    check (rol in ('jefe', 'conductor', 'auxiliar')),
  orden           int default 0,
  creado_en       timestamptz not null default now()
);
create index if not exists idx_miembros_cuadrilla on public.cuadrilla_miembros (cuadrilla_id);

-- 3. La ruta (programación de un carro en un día) puede llevar una cuadrilla
alter table public.rutas
  add column if not exists cuadrilla_id uuid references public.cuadrillas(id) on delete set null;

-- 4. Liberar el candado: una remisión puede tener ENTREGA y RECOGIDA a la vez
drop index if exists idx_paradas_remision_activa;
create unique index if not exists idx_paradas_remision_tipo_activa
  on public.rutas_paradas (remision_id, tipo)
  where estado in ('pendiente', 'en_camino', 'completada');

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.cuadrillas enable row level security;
alter table public.cuadrilla_miembros enable row level security;

drop policy if exists cuadrillas_select on public.cuadrillas;
create policy cuadrillas_select on public.cuadrillas
  for select using (public.my_role() in (
    'gerencia_general', 'coord_admin_control', 'direccion_comercial', 'asesor_comercial',
    'jefe_bodega', 'coord_logistica', 'logistico_campo'));

drop policy if exists cuadrillas_cud on public.cuadrillas;
create policy cuadrillas_cud on public.cuadrillas
  for all using (public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega'))
  with check (public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega'));

drop policy if exists miembros_select on public.cuadrilla_miembros;
create policy miembros_select on public.cuadrilla_miembros
  for select using (public.my_role() in (
    'gerencia_general', 'coord_admin_control', 'direccion_comercial', 'asesor_comercial',
    'jefe_bodega', 'coord_logistica', 'logistico_campo'));

drop policy if exists miembros_cud on public.cuadrilla_miembros;
create policy miembros_cud on public.cuadrilla_miembros
  for all using (public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega'))
  with check (public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega'));

-- =====================================================================
-- Validación:
--   select count(*) from public.cuadrillas;
--   select count(*) from public.cuadrilla_miembros;
-- =====================================================================
