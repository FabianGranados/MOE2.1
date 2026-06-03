-- =====================================================================
-- 030_bodegas_personal.sql · Recursos de logística: bodegas + personal
--
--   · bodegas   → sedes físicas (Decolounge tiene 2)
--   · personal  → personas individuales (montajistas/auxiliares sueltos),
--                 aparte de las cuadrillas; algunas se quedan en bodega
-- =====================================================================

create table if not exists public.bodegas (
  id              uuid primary key default uuid_generate_v4(),
  nombre          text not null,
  direccion       text,
  activa          boolean not null default true,
  notas           text,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz
);

create table if not exists public.personal (
  id              uuid primary key default uuid_generate_v4(),
  nombre          text not null,
  documento       text,
  telefono        text,
  cargo           text,                 -- ej. montajista, conductor, auxiliar
  se_queda_bodega boolean not null default false,
  activo          boolean not null default true,
  notas           text,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz
);

-- ---------------------------------------------------------------------
-- RLS (mismos roles operativos que cuadrillas/vehículos)
-- ---------------------------------------------------------------------
alter table public.bodegas enable row level security;
alter table public.personal enable row level security;

drop policy if exists bodegas_select on public.bodegas;
create policy bodegas_select on public.bodegas
  for select using (public.my_role() in (
    'gerencia_general', 'coord_admin_control', 'direccion_comercial', 'asesor_comercial',
    'jefe_bodega', 'coord_logistica', 'logistico_campo'));

drop policy if exists bodegas_cud on public.bodegas;
create policy bodegas_cud on public.bodegas
  for all using (public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega'))
  with check (public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega'));

drop policy if exists personal_select on public.personal;
create policy personal_select on public.personal
  for select using (public.my_role() in (
    'gerencia_general', 'coord_admin_control', 'direccion_comercial', 'asesor_comercial',
    'jefe_bodega', 'coord_logistica', 'logistico_campo'));

drop policy if exists personal_cud on public.personal;
create policy personal_cud on public.personal
  for all using (public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega'))
  with check (public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega'));

-- =====================================================================
-- Validación:
--   select count(*) from public.bodegas;
--   select count(*) from public.personal;
-- =====================================================================
