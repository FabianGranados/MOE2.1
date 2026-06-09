-- =====================================================================
-- MOE · Maestro de proveedores aprobados / calificados
-- ---------------------------------------------------------------------
-- Extiende la tabla `proveedores` existente (estaba vacía y sin uso) para
-- llevar el alta y verificación de proveedores UNA sola vez (RUT / Cámara /
-- cuenta). Los pagos a proveedores ya aprobados fluyen sin re-validar.
-- =====================================================================

alter table public.proveedores
  add column if not exists tipo text not null default 'empresa',
  add column if not exists categoria text,
  add column if not exists tipo_cuenta text,
  add column if not exists rut_url text,
  add column if not exists camara_url text,
  add column if not exists estado text not null default 'pendiente_verificacion',
  add column if not exists notas text,
  add column if not exists motivo_rechazo text,
  add column if not exists creado_por uuid references public.usuarios(id),
  add column if not exists creado_por_nombre text,
  add column if not exists verificado_por uuid references public.usuarios(id),
  add column if not exists verificado_por_nombre text,
  add column if not exists verificado_en timestamptz,
  add column if not exists actualizado_en timestamptz not null default now();

alter table public.proveedores drop constraint if exists proveedores_estado_check;
alter table public.proveedores add constraint proveedores_estado_check
  check (estado in ('pendiente_verificacion','aprobado','rechazado','inactivo'));
alter table public.proveedores drop constraint if exists proveedores_tipo_check;
alter table public.proveedores add constraint proveedores_tipo_check
  check (tipo in ('empresa','persona'));
alter table public.proveedores drop constraint if exists proveedores_tipo_cuenta_check;
alter table public.proveedores add constraint proveedores_tipo_cuenta_check
  check (tipo_cuenta in ('ahorros','corriente'));

create index if not exists idx_proveedores_estado on public.proveedores(estado);

alter table public.gastos_solicitudes
  add column if not exists proveedor_id uuid references public.proveedores(id);

alter table public.proveedores enable row level security;

drop policy if exists proveedores_select on public.proveedores;
create policy proveedores_select on public.proveedores for select using (
  public.my_role() in ('gerencia_general','coord_admin_control','coord_admin_financiero',
    'asistente_contable','contador_externo','direccion_comercial','asesor_comercial',
    'jefe_bodega','coord_logistica')
);

drop policy if exists proveedores_insert on public.proveedores;
create policy proveedores_insert on public.proveedores for insert with check (
  public.my_role() in ('gerencia_general','coord_admin_control','coord_admin_financiero',
    'asistente_contable','contador_externo')
);

drop policy if exists proveedores_update on public.proveedores;
create policy proveedores_update on public.proveedores for update using (
  public.my_role() in ('gerencia_general','coord_admin_control','coord_admin_financiero',
    'asistente_contable','contador_externo')
);
