-- =====================================================================
-- MOE · Órdenes de Trabajo (OT) a proveedores externos
-- ---------------------------------------------------------------------
-- El comercial solicita la OT desde la cotización vendida; CAC la aprueba.
-- El margen se calcula con el precio de venta de la cotización (no se
-- escribe), comparado con el costo del proveedor. Numeración:
-- P-{proveedorNum}-{numeroEvento}-{versionCotizacion}.
-- =====================================================================
create table if not exists public.ordenes_trabajo (
  id uuid primary key default uuid_generate_v4(),
  numero text,
  proveedor_num int,
  cotizacion_id text,
  numero_evento text,
  version_cotizacion int,
  proveedor_id uuid references public.proveedores(id),
  proveedor_nombre text,
  proveedor_nit text,
  proveedor_cotizacion_num text,
  concepto text,
  renglones jsonb not null default '[]'::jsonb,
  total_venta numeric not null default 0,
  total_compra numeric not null default 0,
  margen_pct numeric not null default 0,
  condiciones_pago text default 'CONTADO',
  cotizacion_proveedor_url text,
  fecha_recogida date,
  hora_recogida text,
  fecha_devolucion date,
  hora_devolucion text,
  direccion text,
  contacto_sitio text,
  contacto_sitio_cargo text,
  contacto_sitio_cel text,
  estado text not null default 'pendiente_cac'
    check (estado in ('borrador','pendiente_cac','aprobada','rechazada','anulada')),
  motivo_rechazo text,
  excepcion_margen boolean not null default false,
  excepcion_motivo text,
  creado_por uuid references public.usuarios(id),
  creado_por_nombre text,
  aprobado_por uuid references public.usuarios(id),
  aprobado_por_nombre text,
  aprobado_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists idx_ot_cotizacion on public.ordenes_trabajo(cotizacion_id);
create index if not exists idx_ot_estado on public.ordenes_trabajo(estado);

alter table public.ordenes_trabajo enable row level security;

drop policy if exists ot_select on public.ordenes_trabajo;
create policy ot_select on public.ordenes_trabajo for select using (
  public.my_role() in ('gerencia_general','coord_admin_control','coord_admin_financiero',
    'asistente_contable','contador_externo','direccion_comercial','asesor_comercial',
    'jefe_bodega','coord_logistica')
);

drop policy if exists ot_insert on public.ordenes_trabajo;
create policy ot_insert on public.ordenes_trabajo for insert with check (
  public.my_role() in ('gerencia_general','direccion_comercial','asesor_comercial','coord_admin_control')
);

drop policy if exists ot_update on public.ordenes_trabajo;
create policy ot_update on public.ordenes_trabajo for update using (
  public.my_role() in ('gerencia_general','coord_admin_control','direccion_comercial','asesor_comercial')
);
