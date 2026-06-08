-- =====================================================================
-- MOE · Migración 055 · Abonos de cartera (pagos parciales)
--
-- Una cuenta por cobrar puede recibir varios abonos hasta saldarse. El saldo
-- = monto − suma(abonos). Cuando el saldo llega a 0, la cuenta se marca
-- saldada. Es la base para estado de cuenta y conciliación bancaria.
-- =====================================================================

create table if not exists public.cartera_abonos (
  id          uuid primary key default uuid_generate_v4(),
  cartera_id  uuid not null references public.cartera_manual(id) on delete cascade,
  monto       numeric(14,2) not null check (monto > 0),
  fecha       date not null default current_date,
  metodo      text,
  banco       text,
  referencia  text,
  notas       text,
  creado_por  uuid references public.usuarios(id) on delete set null,
  creado_en   timestamptz not null default now()
);
create index if not exists idx_cartera_abonos_cartera on public.cartera_abonos (cartera_id);

alter table public.cartera_abonos enable row level security;

do $$
begin
  drop policy if exists cartera_abonos_select on public.cartera_abonos;
  drop policy if exists cartera_abonos_write  on public.cartera_abonos;
  drop policy if exists cartera_abonos_delete on public.cartera_abonos;
end $$;

create policy cartera_abonos_select on public.cartera_abonos for select using (
  public.my_role() = any (array['gerencia_general','direccion_comercial','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo'])
);
create policy cartera_abonos_write on public.cartera_abonos for insert with check (
  public.my_role() = any (array['gerencia_general','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo'])
);
create policy cartera_abonos_delete on public.cartera_abonos for delete using (
  public.my_role() = any (array['gerencia_general','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo'])
);
