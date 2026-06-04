-- =====================================================================
-- MOE · Migración 017 · Promociones del portal del cliente
--
-- Banners promocionales que gerencia/dirección comercial crean y editan
-- desde "Catálogo y precios". El portal del cliente los muestra en el
-- panel derecho (Mes del Padre, Mundial, etc.) con vigencia opcional.
-- =====================================================================

create table if not exists public.promociones (
  id              uuid primary key default uuid_generate_v4(),

  titulo          text not null,
  descripcion     text,
  etiqueta        text,            -- badge corto: "5% OFF", "MUNDIAL", "NUEVO"
  cta_texto       text,            -- llamado a la acción: "Escríbele a tu comercial"
  color           text not null default 'magenta'
    check (color in ('magenta', 'dorado', 'verde', 'azul', 'morado', 'oscuro')),
  imagen_url      text,            -- imagen de fondo opcional

  orden           int  not null default 0,
  activa          boolean not null default true,
  vigencia_desde  date,
  vigencia_hasta  date,

  created_by      uuid references public.usuarios(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists idx_promociones_activa on public.promociones (activa, orden);

alter table public.promociones enable row level security;

-- Lectura: cualquier usuario autenticado (incluye el rol cliente).
drop policy if exists promociones_select on public.promociones;
create policy promociones_select on public.promociones
  for select using (auth.uid() is not null);

-- Escritura: solo gerencia y dirección comercial.
drop policy if exists promociones_insert on public.promociones;
create policy promociones_insert on public.promociones
  for insert with check (
    public.my_role() in ('gerencia_general', 'direccion_comercial')
  );

drop policy if exists promociones_update on public.promociones;
create policy promociones_update on public.promociones
  for update using (
    public.my_role() in ('gerencia_general', 'direccion_comercial')
  );

drop policy if exists promociones_delete on public.promociones;
create policy promociones_delete on public.promociones
  for delete using (
    public.my_role() in ('gerencia_general', 'direccion_comercial')
  );
