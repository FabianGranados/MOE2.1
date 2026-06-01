-- =====================================================================
-- MOE · Migración 026 · Logística (vehículos + rutas + paradas)
-- =====================================================================

-- ---------------------------------------------------------------------
-- VEHÍCULOS · flota propia de Decolounge
-- ---------------------------------------------------------------------
create table if not exists public.vehiculos (
  id              uuid primary key default uuid_generate_v4(),
  placa           text not null unique,
  marca           text,
  modelo          text,
  ano             int,
  tipo            text check (tipo in ('camion', 'furgon', 'van', 'camioneta', 'otro')),
  capacidad_kg    numeric,
  capacidad_m3    numeric,
  conductor_id    uuid references public.usuarios(id),
  estado          text not null default 'disponible'
    check (estado in ('disponible', 'en_ruta', 'mantenimiento', 'inactivo')),
  notas           text,
  activo          boolean not null default true,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);

create index if not exists idx_vehiculos_estado on public.vehiculos (estado) where activo = true;

-- ---------------------------------------------------------------------
-- RUTAS · programación diaria
-- ---------------------------------------------------------------------
create sequence if not exists rutas_seq start 1;

create table if not exists public.rutas (
  id              uuid primary key default uuid_generate_v4(),
  numero          text unique not null
    default 'RT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('rutas_seq')::text, 5, '0'),
  fecha           date not null,
  vehiculo_id     uuid references public.vehiculos(id),
  conductor_id    uuid references public.usuarios(id),
  conductor_nombre text,
  estado          text not null default 'planificada'
    check (estado in ('planificada', 'en_ruta', 'completada', 'cancelada')),
  hora_salida_estimada time,
  hora_salida_real     timestamptz,
  hora_retorno_estimada time,
  hora_retorno_real    timestamptz,
  km_iniciales    int,
  km_finales      int,
  notas           text,
  creado_por      uuid references public.usuarios(id),
  creado_en       timestamptz not null default now()
);

create index if not exists idx_rutas_fecha on public.rutas (fecha);
create index if not exists idx_rutas_estado on public.rutas (estado);

-- ---------------------------------------------------------------------
-- PARADAS · cada remisión asignada a una ruta es una parada
-- ---------------------------------------------------------------------
create table if not exists public.rutas_paradas (
  id              uuid primary key default uuid_generate_v4(),
  ruta_id         uuid not null references public.rutas(id) on delete cascade,
  remision_id     uuid not null references public.remisiones(id) on delete cascade,
  orden           int default 1,
  tipo            text not null default 'entrega'
    check (tipo in ('entrega', 'recogida')),
  hora_estimada   time,
  hora_real       timestamptz,
  estado          text not null default 'pendiente'
    check (estado in ('pendiente', 'en_camino', 'completada', 'no_realizada')),

  -- Confirmación en sitio (logístico de campo)
  recibido_por_nombre  text,
  recibido_por_doc     text,
  firma_url            text,
  foto_montaje_url     text,
  observaciones        text,

  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);

create index if not exists idx_paradas_ruta on public.rutas_paradas (ruta_id, orden);
create index if not exists idx_paradas_remision on public.rutas_paradas (remision_id);

-- Una remisión sólo puede estar en una parada activa
create unique index if not exists idx_paradas_remision_activa
  on public.rutas_paradas (remision_id)
  where estado in ('pendiente', 'en_camino', 'completada');

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.vehiculos enable row level security;
alter table public.rutas enable row level security;
alter table public.rutas_paradas enable row level security;

-- Vehículos: SELECT amplio (staff interno ve la flota)
drop policy if exists vehiculos_select on public.vehiculos;
create policy vehiculos_select on public.vehiculos
  for select using (
    public.my_role() in (
      'gerencia_general', 'coord_admin_control', 'coord_admin_financiero',
      'asistente_contable', 'contador_externo',
      'direccion_comercial', 'asesor_comercial',
      'jefe_bodega', 'coord_logistica', 'logistico_campo'
    )
  );

drop policy if exists vehiculos_insert on public.vehiculos;
create policy vehiculos_insert on public.vehiculos
  for insert with check (
    public.my_role() in ('gerencia_general', 'coord_logistica', 'coord_admin_control')
  );

drop policy if exists vehiculos_update on public.vehiculos;
create policy vehiculos_update on public.vehiculos
  for update using (
    public.my_role() in ('gerencia_general', 'coord_logistica', 'coord_admin_control')
  );

-- Rutas: SELECT amplio, INSERT/UPDATE logística + bodega
drop policy if exists rutas_select on public.rutas;
create policy rutas_select on public.rutas
  for select using (
    public.my_role() in (
      'gerencia_general', 'coord_admin_control',
      'direccion_comercial', 'asesor_comercial',
      'jefe_bodega', 'coord_logistica', 'logistico_campo'
    )
  );

drop policy if exists rutas_insert on public.rutas;
create policy rutas_insert on public.rutas
  for insert with check (
    public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega')
  );

drop policy if exists rutas_update on public.rutas;
create policy rutas_update on public.rutas
  for update using (
    public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega', 'logistico_campo')
  );

-- Paradas
drop policy if exists paradas_select on public.rutas_paradas;
create policy paradas_select on public.rutas_paradas
  for select using (
    public.my_role() in (
      'gerencia_general', 'coord_admin_control',
      'direccion_comercial', 'asesor_comercial',
      'jefe_bodega', 'coord_logistica', 'logistico_campo'
    )
  );

drop policy if exists paradas_insert on public.rutas_paradas;
create policy paradas_insert on public.rutas_paradas
  for insert with check (
    public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega')
  );

drop policy if exists paradas_update on public.rutas_paradas;
create policy paradas_update on public.rutas_paradas
  for update using (
    public.my_role() in ('gerencia_general', 'coord_logistica', 'jefe_bodega', 'logistico_campo')
  );

-- =====================================================================
-- Validación:
--   select count(*) from public.vehiculos;
--   select count(*) from public.rutas;
--   select count(*) from public.rutas_paradas;
-- =====================================================================
