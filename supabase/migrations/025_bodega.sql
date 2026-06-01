-- =====================================================================
-- MOE · Migración 025 · Operación de Bodega (armado y daños)
--
-- Agrega a remisiones el estado operativo de bodega y crea la tabla
-- de daños para registrar lo que vuelve dañado del evento.
--
-- Flujo:
--   pendiente_armado → armada → en_uso → por_revisar → finalizada
--
-- Cuando el comercial finaliza la remisión, automáticamente queda
-- en pendiente_armado. Bodega la arma. Cuando vuelve del evento
-- la marca como por_revisar y reporta daños si los hay.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Estado operativo de bodega en remisiones
-- ---------------------------------------------------------------------
alter table public.remisiones
  add column if not exists estado_bodega text default 'pendiente_armado'
    check (estado_bodega in (
      'pendiente_armado',  -- comercial finalizó, bodega aún no arma
      'armada',            -- bodega armó la carga, lista para salir
      'en_uso',            -- en el evento del cliente
      'por_revisar',       -- volvió a bodega, falta inspección
      'finalizada'         -- todo OK, ciclo cerrado
    )),
  add column if not exists armado_por uuid references public.usuarios(id),
  add column if not exists armado_por_nombre text,
  add column if not exists armado_en timestamptz,
  add column if not exists notas_armado text,
  add column if not exists devolucion_por uuid references public.usuarios(id),
  add column if not exists devolucion_por_nombre text,
  add column if not exists devolucion_en timestamptz,
  add column if not exists notas_devolucion text;

-- Las remisiones existentes finalizadas pasan a pendiente_armado
update public.remisiones
  set estado_bodega = 'pendiente_armado'
  where finalizada = true and estado_bodega is null;

create index if not exists idx_remisiones_estado_bodega
  on public.remisiones (estado_bodega)
  where finalizada = true;

-- ---------------------------------------------------------------------
-- 2) Tabla de daños
-- ---------------------------------------------------------------------
create table if not exists public.danos (
  id                  uuid primary key default uuid_generate_v4(),
  remision_id         uuid not null references public.remisiones(id) on delete cascade,
  producto_nombre     text not null,
  cantidad            int not null default 1 check (cantidad > 0),
  descripcion         text,
  foto_url            text,
  monto_reposicion    numeric(14,2),  -- costo estimado para cobrar al cliente
  cobrado_al_cliente  boolean default false,

  creado_por          uuid references public.usuarios(id),
  creado_por_nombre   text,
  creado_en           timestamptz not null default now()
);

create index if not exists idx_danos_remision on public.danos (remision_id);
create index if not exists idx_danos_fecha on public.danos (creado_en desc);

-- ---------------------------------------------------------------------
-- 3) RLS · Bodega/Logística pueden actualizar estado_bodega de remisiones
--    finalizadas. Las demás policies de remisiones quedan igual.
-- ---------------------------------------------------------------------
drop policy if exists remisiones_update_bodega on public.remisiones;
create policy remisiones_update_bodega on public.remisiones
  for update using (
    public.my_role() in ('jefe_bodega', 'coord_logistica', 'logistico_campo',
                         'gerencia_general', 'direccion_comercial', 'asesor_comercial')
    and finalizada = true
  );

-- ---------------------------------------------------------------------
-- 4) RLS daños
-- ---------------------------------------------------------------------
alter table public.danos enable row level security;

drop policy if exists danos_select on public.danos;
create policy danos_select on public.danos
  for select using (
    public.my_role() in (
      'gerencia_general', 'direccion_comercial', 'asesor_comercial',
      'asistente_contable', 'contador_externo',
      'coord_admin_control', 'coord_admin_financiero',
      'jefe_bodega', 'coord_logistica', 'logistico_campo'
    )
  );

drop policy if exists danos_insert on public.danos;
create policy danos_insert on public.danos
  for insert with check (
    public.my_role() in (
      'jefe_bodega', 'coord_logistica', 'logistico_campo',
      'gerencia_general', 'direccion_comercial'
    )
  );

drop policy if exists danos_update on public.danos;
create policy danos_update on public.danos
  for update using (
    public.my_role() in (
      'jefe_bodega', 'coord_logistica',
      'gerencia_general', 'asistente_contable', 'coord_admin_financiero'
    )
  );

-- =====================================================================
-- Validación:
--   select count(*) from public.remisiones where estado_bodega is not null;
--   select count(*) from public.danos;
-- =====================================================================
