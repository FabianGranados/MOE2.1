-- =====================================================================
-- MOE · Migración 048 · Descuento del comercial (1–15%) + notificaciones
--
-- 1) cotizaciones.descuento_pct: descuento porcentual que aplica el comercial
--    sobre el subtotal de PRODUCTOS (no sobre transporte/adicionales). El
--    precio de cada producto NO se toca; el descuento es una línea aparte.
--
-- 2) public.notificaciones: bandeja simple de avisos internos dirigidos a un
--    rol. La estrena el aviso de descuento a Dirección Comercial, pero queda
--    lista para otros tipos a futuro.
--
-- 3) trigger: cuando una cotización cambia su descuento_pct a un valor > 0,
--    se inserta una notificación para 'direccion_comercial' (Gerencia también
--    las ve por RLS). Idempotente: solo dispara cuando el valor cambia.
-- =====================================================================

-- 1) Columna de descuento porcentual ----------------------------------
alter table public.cotizaciones
  add column if not exists descuento_pct integer not null default 0
  check (descuento_pct >= 0 and descuento_pct <= 15);

-- 2) Tabla de notificaciones ------------------------------------------
create table if not exists public.notificaciones (
  id                bigserial primary key,
  destinatario_rol  text not null,
  tipo              text not null default 'info',
  titulo            text not null,
  cuerpo            text,
  data              jsonb,
  leido             boolean not null default false,
  creado_por        uuid,
  creado_por_nombre text,
  created_at        timestamptz not null default now()
);
create index if not exists idx_notif_rol on public.notificaciones (destinatario_rol, leido, created_at desc);

alter table public.notificaciones enable row level security;

drop policy if exists notif_select on public.notificaciones;
create policy notif_select on public.notificaciones
  for select using (
    destinatario_rol = public.my_role() or public.my_role() = 'gerencia_general'
  );

drop policy if exists notif_update on public.notificaciones;
create policy notif_update on public.notificaciones
  for update using (
    destinatario_rol = public.my_role() or public.my_role() = 'gerencia_general'
  );

-- 3) Trigger de aviso de descuento ------------------------------------
create or replace function public.notificar_descuento_cotizacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.descuento_pct, 0) > 0
     and (tg_op = 'INSERT' or new.descuento_pct is distinct from old.descuento_pct)
  then
    insert into public.notificaciones
      (destinatario_rol, tipo, titulo, cuerpo, data, creado_por, creado_por_nombre)
    values
      ('direccion_comercial', 'descuento', 'Descuento aplicado a un cliente',
       format('%s aplicó %s%% de descuento a %s (cotización %s).',
              coalesce(new.comercial_alias, 'Un comercial'),
              new.descuento_pct,
              coalesce(new.razon_social, 'un cliente'),
              coalesce(new.numero, '—')),
       jsonb_build_object(
         'cotizacion_id', new.id,
         'pct', new.descuento_pct,
         'cliente', new.razon_social,
         'numero', new.numero,
         'comercial', new.comercial_alias
       ),
       auth.uid(),
       (select nombre from public.usuarios where id = auth.uid()));
  end if;
  return new;
end
$$;

drop trigger if exists trg_notificar_descuento on public.cotizaciones;
create trigger trg_notificar_descuento
  after insert or update of descuento_pct on public.cotizaciones
  for each row execute function public.notificar_descuento_cotizacion();
