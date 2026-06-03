-- =====================================================================
-- MOE · Migración 032 · Catálogo comercial (marketplace)
--
-- El catálogo es la vitrina de VENTA, separada del inventario operativo.
--   · Inventario  = unidades físicas sueltas con serial (poltronas, puffs)
--   · Catálogo    = lo que se vende/cotiza, agrupado por COLECCIONES
--                   (ej. "Mobiliario Lounge"), con precio y foto. Un ítem
--                   puede ser una pieza suelta o un PAQUETE (ej. juego de
--                   sala completo) con su descripción de qué incluye.
--
-- Quién interactúa:
--   · Comercial (gerencia/dirección): CRUD del catálogo
--   · Asesores: lectura (consulta para cotizar)
--   · Cliente: lectura SOLO de lo activo (autocotizador — bloque 3)
--
-- Disponibilidad real se valida contra inventario por el comercial
-- al recibir el pedido (bloque 4). El catálogo no maneja stock.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) COLECCIONES
-- ---------------------------------------------------------------------
create table if not exists public.catalogo_colecciones (
  id          uuid primary key default uuid_generate_v4(),
  nombre      text not null unique,
  descripcion text,
  foto_url    text,                       -- portada de la colección (opcional)
  orden       int  not null default 0,
  activo      boolean not null default true,
  creado_por  uuid references public.usuarios(id),
  creado_en   timestamptz not null default now()
);

-- Semilla inicial (renombrables/borrables desde la UI)
insert into public.catalogo_colecciones (nombre, orden) values
  ('Mobiliario Lounge', 10),
  ('Mesas y Sillas',    20),
  ('Mantelería',        30),
  ('Iluminación',       40),
  ('Decoración',        50),
  ('Servicios',         60)
on conflict (nombre) do nothing;

-- ---------------------------------------------------------------------
-- 2) PRODUCTOS del catálogo
-- ---------------------------------------------------------------------
create table if not exists public.catalogo_productos (
  id             uuid primary key default uuid_generate_v4(),
  coleccion_id   uuid references public.catalogo_colecciones(id) on delete set null,
  codigo         text,
  nombre         text not null,
  descripcion    text,
  precio         numeric(14,2) not null default 0,   -- precio base por día/evento
  foto_url       text,
  es_paquete     boolean not null default false,     -- ej. juego de sala completo
  incluye        text,                                -- qué trae el paquete (texto libre)
  orden          int not null default 0,
  activo         boolean not null default true,
  creado_por     uuid references public.usuarios(id),
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists idx_catprod_coleccion on public.catalogo_productos (coleccion_id) where activo = true;
create index if not exists idx_catprod_nombre    on public.catalogo_productos (lower(nombre));

-- ---------------------------------------------------------------------
-- 3) RLS
-- ---------------------------------------------------------------------
alter table public.catalogo_colecciones enable row level security;
alter table public.catalogo_productos   enable row level security;

-- SELECT: staff ve todo; el cliente sólo lo activo (marketplace)
drop policy if exists catcol_select on public.catalogo_colecciones;
create policy catcol_select on public.catalogo_colecciones for select using (
  auth.uid() is not null and (public.my_role() <> 'cliente' or activo = true)
);

drop policy if exists catprod_select on public.catalogo_productos;
create policy catprod_select on public.catalogo_productos for select using (
  auth.uid() is not null and (public.my_role() <> 'cliente' or activo = true)
);

-- INSERT/UPDATE/DELETE: área comercial (gerencia + dirección comercial)
drop policy if exists catcol_write on public.catalogo_colecciones;
create policy catcol_write on public.catalogo_colecciones for all using (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
) with check (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
);

drop policy if exists catprod_write on public.catalogo_productos;
create policy catprod_write on public.catalogo_productos for all using (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
) with check (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
);

-- ---------------------------------------------------------------------
-- 4) STORAGE · bucket público para fotos del catálogo
--    (las imágenes del marketplace no son sensibles → URL pública,
--     sin firmar; el cliente las ve directo)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('catalogo', 'catalogo', true, 5242880)
on conflict (id) do nothing;

drop policy if exists "catalogo lectura publica" on storage.objects;
create policy "catalogo lectura publica" on storage.objects
  for select using (bucket_id = 'catalogo');

drop policy if exists "catalogo escribe staff" on storage.objects;
create policy "catalogo escribe staff" on storage.objects
  for insert with check (
    bucket_id = 'catalogo' and public.my_role() in ('gerencia_general', 'direccion_comercial')
  );

drop policy if exists "catalogo actualiza staff" on storage.objects;
create policy "catalogo actualiza staff" on storage.objects
  for update using (
    bucket_id = 'catalogo' and public.my_role() in ('gerencia_general', 'direccion_comercial')
  );

drop policy if exists "catalogo borra staff" on storage.objects;
create policy "catalogo borra staff" on storage.objects
  for delete using (
    bucket_id = 'catalogo' and public.my_role() in ('gerencia_general', 'direccion_comercial')
  );

-- =====================================================================
-- Validación:
--   select count(*) from public.catalogo_colecciones;   -- 6
--   select * from public.catalogo_productos limit 5;
-- =====================================================================
