-- =====================================================================
-- MOE · Migración 052 · Cartera manual (puente temporal)
--
-- Mientras el sistema se llena de datos reales (cotizaciones + pagos), el
-- área de contabilidad necesita cargar A MANO la cartera que YA existe hoy:
-- qué clientes deben, cuánto y cuándo deben pagar.
--
-- Esto vive APARTE de la cartera automática (que se calcula desde las
-- cotizaciones VENDIDO con saldo). No se mezcla en cotizaciones ni en
-- reportes de utilidad. Más adelante, cuando todo corra con info real, se
-- puede "cerrar" simplemente dejando de usar esta tabla.
-- =====================================================================

create table if not exists public.cartera_manual (
  id                 uuid primary key default uuid_generate_v4(),
  cliente_nombre     text not null,
  numero_doc         text,
  telefono           text,
  concepto           text,                 -- ej: "Factura 123" / "Evento marzo"
  monto              numeric(14,2) not null check (monto >= 0),
  fecha_vencimiento  date not null,        -- cuándo debe pagar
  estado             text not null default 'pendiente' check (estado in ('pendiente', 'pagada')),
  comercial          text,
  notas              text,
  creado_por         uuid references public.usuarios(id) on delete set null,
  creado_en          timestamptz not null default now(),
  actualizado_en     timestamptz not null default now()
);

create index if not exists idx_cartera_manual_estado on public.cartera_manual (estado, fecha_vencimiento);

alter table public.cartera_manual enable row level security;

-- Solo contabilidad/financiero/gerencia gestionan la cartera manual.
-- (dirección comercial puede ver la cartera, pero no cargar saldos a mano)
do $$
begin
  drop policy if exists cartera_manual_select on public.cartera_manual;
  drop policy if exists cartera_manual_write  on public.cartera_manual;
  drop policy if exists cartera_manual_update on public.cartera_manual;
  drop policy if exists cartera_manual_delete on public.cartera_manual;
end $$;

create policy cartera_manual_select on public.cartera_manual for select using (
  public.my_role() = any (array['gerencia_general','direccion_comercial','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo'])
);
create policy cartera_manual_write on public.cartera_manual for insert with check (
  public.my_role() = any (array['gerencia_general','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo'])
);
create policy cartera_manual_update on public.cartera_manual for update using (
  public.my_role() = any (array['gerencia_general','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo'])
);
create policy cartera_manual_delete on public.cartera_manual for delete using (
  public.my_role() = any (array['gerencia_general','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo'])
);
