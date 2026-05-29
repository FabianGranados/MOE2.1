-- =====================================================================
-- MOE · Migración 013 · Sistema de comisiones progresivas
--
-- Cubre las 3 fases del módulo de comisiones:
--   · Fase 1: tramos progresivos, dashboard, NITs bloqueados
--   · Fase 2: descuentos especiales aplicados a cotización vendida
--   · Fase 3: liquidación inmutable de mes calendario
--
-- Reglas operativas (no se enforzan en SQL, las computa la app):
--   · V = sum(base_comisionable - descuento) de cotizaciones VENDIDAS,
--     versión vigente, evento en el mes, pagadas al 100%, cliente
--     NO bloqueado.
--   · Plazo límite de pago: último día del 2do mes después del evento.
--     Si no se pagó al 100% antes, pierde para siempre (no arrastra).
--   · Tramos: V<umbral_minimo=0, V<=tramo1_hasta=V*tramo1%, sino
--     comisión = (tramo1_hasta*tramo1%) + (V-tramo1_hasta)*tramo2%
-- =====================================================================

-- ---------------------------------------------------------------------
-- TABLA 1: configuración vigente de tramos
-- ---------------------------------------------------------------------
create table if not exists public.rangos_comision (
  id                   uuid primary key default uuid_generate_v4(),
  umbral_minimo        numeric(14,2) not null default 40000000,
  tramo1_hasta         numeric(14,2) not null default 70000000,
  tramo1_porcentaje    numeric(6,3)  not null default 1.5,
  tramo2_porcentaje    numeric(6,3)  not null default 2.0,
  vigente_desde        date          not null default current_date,
  vigente_hasta        date,
  creado_por           uuid          references public.usuarios(id),
  creado_en            timestamptz   not null default now(),
  motivo               text
);

-- Seed con los valores que dio Decolounge
insert into public.rangos_comision
  (umbral_minimo, tramo1_hasta, tramo1_porcentaje, tramo2_porcentaje, vigente_desde, motivo)
select 40000000, 70000000, 1.5, 2.0, '2026-01-01', 'Tramos iniciales'
where not exists (select 1 from public.rangos_comision);

-- ---------------------------------------------------------------------
-- TABLA 2: NITs / documentos que NO comisionan a ningún comercial
-- ---------------------------------------------------------------------
create table if not exists public.clientes_no_comisionables (
  id                uuid primary key default uuid_generate_v4(),
  numero_doc        text not null,
  razon_social      text,
  motivo            text,
  creado_por        uuid references public.usuarios(id),
  creado_en         timestamptz not null default now(),
  unique (numero_doc)
);

-- ---------------------------------------------------------------------
-- TABLA 3: liquidación de mes (inmutable después de crearse)
-- ---------------------------------------------------------------------
create table if not exists public.comisiones_mes_liquidado (
  id                  uuid primary key default uuid_generate_v4(),
  anio                smallint not null,
  mes                 smallint not null check (mes between 1 and 12),
  comercial_id        uuid not null references public.usuarios(id),
  v_total             numeric(14,2) not null default 0,
  comision_calculada  numeric(14,2) not null default 0,
  tramos_aplicados    jsonb not null,
  eventos_incluidos   jsonb not null default '[]'::jsonb,
  liquidado_por       uuid references public.usuarios(id),
  liquidado_en        timestamptz not null default now(),
  unique (anio, mes, comercial_id)
);

create index if not exists idx_comis_mes_anio_mes on public.comisiones_mes_liquidado (anio, mes);
create index if not exists idx_comis_mes_comercial on public.comisiones_mes_liquidado (comercial_id);

-- ---------------------------------------------------------------------
-- EXTENDER cotizaciones para descuento especial
-- ---------------------------------------------------------------------
alter table public.cotizaciones
  add column if not exists descuento_aplicado     numeric(14,2) default 0,
  add column if not exists descuento_motivo       text,
  add column if not exists descuento_aplicado_por uuid references public.usuarios(id),
  add column if not exists descuento_aplicado_en  timestamptz;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.rangos_comision            enable row level security;
alter table public.clientes_no_comisionables  enable row level security;
alter table public.comisiones_mes_liquidado   enable row level security;

-- rangos_comision: todos lo leen, solo gerencia y dirección lo modifican
drop policy if exists rangos_select on public.rangos_comision;
drop policy if exists rangos_write  on public.rangos_comision;
create policy rangos_select on public.rangos_comision
  for select using (auth.uid() is not null);
create policy rangos_write on public.rangos_comision
  for all using (public.my_role() in ('gerencia_general', 'direccion_comercial'));

-- clientes_no_comisionables: todos lo leen, gerencia/dirección/admin lo manejan
drop policy if exists clientes_nc_select on public.clientes_no_comisionables;
drop policy if exists clientes_nc_write  on public.clientes_no_comisionables;
create policy clientes_nc_select on public.clientes_no_comisionables
  for select using (auth.uid() is not null);
create policy clientes_nc_write on public.clientes_no_comisionables
  for all using (
    public.my_role() in ('gerencia_general', 'direccion_comercial',
                         'coord_admin_control', 'coord_admin_financiero')
  );

-- comisiones_mes_liquidado: asesor ve sus liquidaciones, gerencia/finance ven todas,
-- contador/asistente las pueden crear, nadie las puede modificar (snapshot inmutable).
drop policy if exists comis_mes_select  on public.comisiones_mes_liquidado;
drop policy if exists comis_mes_insert  on public.comisiones_mes_liquidado;
create policy comis_mes_select on public.comisiones_mes_liquidado
  for select using (
    public.my_role() in ('gerencia_general', 'direccion_comercial',
                         'coord_admin_financiero', 'coord_admin_control',
                         'contador_externo', 'asistente_contable')
    or (public.my_role() = 'asesor_comercial' and comercial_id = auth.uid())
  );
create policy comis_mes_insert on public.comisiones_mes_liquidado
  for insert with check (
    public.my_role() in ('gerencia_general', 'direccion_comercial',
                         'contador_externo', 'asistente_contable')
  );
-- No creamos policies de UPDATE/DELETE: por defecto Postgres niega.
-- Una vez liquidado, el snapshot queda inmutable.

-- =====================================================================
-- Validación rápida
--   select * from public.rangos_comision;       -- debe haber 1 fila seed
--   select count(*) from public.clientes_no_comisionables;  -- 0
--   select count(*) from public.comisiones_mes_liquidado;   -- 0
--   select column_name from information_schema.columns
--     where table_name='cotizaciones' and column_name like 'descuento%';
-- =====================================================================
