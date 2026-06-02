-- =====================================================================
-- MOE · Migración 028 · Inventario individual con serial
--
-- Modelo:
--   inventario_categorias  ej. Poltronas, Sofás, Mesas, Sillas...
--   inventario_productos   ej. "Poltrona California" (tipo/modelo)
--                          con foto, código base, descripción
--   inventario_items       cada unidad física con su serial único
--                          (estado: disponible, en_evento, dañado,
--                          reparación, baja), ubicación, notas
--
-- Quién interactúa:
--   · Bodega: CRUD completo de productos, items, movimientos
--   · Logística: ver estado y ubicación (lectura)
--   · Comercial: ver el catálogo para cotizar (lectura)
--   · Gerencia: todo
--
-- Sin precios — el inventario es operativo, los precios viven en el
-- catálogo de cotización (legacy por ahora, integraremos después).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) CATEGORÍAS
-- ---------------------------------------------------------------------
create table if not exists public.inventario_categorias (
  id              uuid primary key default uuid_generate_v4(),
  nombre          text not null unique,
  orden           int not null default 0,
  icono           text,             -- emoji o nombre de icono lucide
  activo          boolean not null default true,
  creado_en       timestamptz not null default now()
);

-- Seed inicial con las categorías del Excel
insert into public.inventario_categorias (nombre, orden, icono) values
  ('Poltronas',         10, '🛋️'),
  ('Puff',              20, '🪑'),
  ('Sofás',             30, '🛋️'),
  ('Mesas',             40, '🍽️'),
  ('Barras y counter',  50, '🍸'),
  ('Silletería',        60, '🪑'),
  ('Accesorios',        70, '✨'),
  ('Separadores',       80, '🚪'),
  ('Mobiliario lounge', 90, '🛋️')
on conflict (nombre) do nothing;

-- ---------------------------------------------------------------------
-- 2) PRODUCTOS (tipos/modelos de mobiliario)
-- ---------------------------------------------------------------------
create table if not exists public.inventario_productos (
  id              uuid primary key default uuid_generate_v4(),
  categoria_id    uuid not null references public.inventario_categorias(id),
  nombre          text not null,
  codigo_base     text,             -- prefijo para serials, ej. POL-CAL
  descripcion     text,
  foto_url        text,
  color           text,
  material        text,
  medidas         text,             -- texto libre, ej. "100x80x70 cm"
  notas           text,
  activo          boolean not null default true,
  creado_por      uuid references public.usuarios(id),
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),

  unique (categoria_id, nombre)
);

create index if not exists idx_prod_categoria on public.inventario_productos (categoria_id) where activo = true;
create index if not exists idx_prod_nombre on public.inventario_productos (lower(nombre));

-- ---------------------------------------------------------------------
-- 3) ITEMS (unidades físicas con serial único)
-- ---------------------------------------------------------------------
create table if not exists public.inventario_items (
  id              uuid primary key default uuid_generate_v4(),
  producto_id     uuid not null references public.inventario_productos(id) on delete cascade,
  codigo          text not null unique,    -- serial único, ej. POL-CAL-001
  estado          text not null default 'disponible'
    check (estado in (
      'disponible',   -- en bodega, listo para alquilar
      'en_evento',    -- saliendo a un evento
      'reservado',    -- apartado para evento futuro
      'reparacion',   -- en proceso de reparación
      'danado',       -- dañado, pendiente decisión
      'baja'          -- dado de baja, fuera del inventario activo
    )),
  ubicacion       text,                   -- bodega A, fila 3, etc.
  notas           text,
  comprado_en     date,
  ultimo_evento_id uuid references public.cotizaciones(id),  -- opcional, trazabilidad
  creado_por      uuid references public.usuarios(id),
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);

create index if not exists idx_items_producto on public.inventario_items (producto_id);
create index if not exists idx_items_estado on public.inventario_items (estado);

-- ---------------------------------------------------------------------
-- 4) MOVIMIENTOS (historial · audit de cada cambio de estado)
-- ---------------------------------------------------------------------
create table if not exists public.inventario_movimientos (
  id              uuid primary key default uuid_generate_v4(),
  item_id         uuid not null references public.inventario_items(id) on delete cascade,
  tipo            text not null check (tipo in (
    'creado', 'cambio_estado', 'cambio_ubicacion', 'baja', 'reparacion', 'devuelto'
  )),
  estado_anterior text,
  estado_nuevo    text,
  ubicacion_anterior text,
  ubicacion_nueva text,
  motivo          text,
  evento_id       uuid references public.cotizaciones(id),
  usuario_id      uuid references public.usuarios(id),
  usuario_nombre  text,
  creado_en       timestamptz not null default now()
);

create index if not exists idx_mov_item on public.inventario_movimientos (item_id, creado_en desc);

-- ---------------------------------------------------------------------
-- 5) Vista útil: productos con conteos por estado
-- ---------------------------------------------------------------------
create or replace view public.inventario_productos_resumen as
  select
    p.id, p.categoria_id, p.nombre, p.codigo_base, p.foto_url,
    p.color, p.material, p.medidas, p.descripcion, p.activo,
    c.nombre as categoria_nombre,
    count(i.id) filter (where i.estado = 'disponible') as cant_disponible,
    count(i.id) filter (where i.estado = 'en_evento')  as cant_en_evento,
    count(i.id) filter (where i.estado = 'reservado')  as cant_reservado,
    count(i.id) filter (where i.estado = 'reparacion') as cant_reparacion,
    count(i.id) filter (where i.estado = 'danado')     as cant_danado,
    count(i.id) filter (where i.estado = 'baja')       as cant_baja,
    count(i.id) filter (where i.estado <> 'baja')      as cant_activo,
    count(i.id)                                          as cant_total
  from public.inventario_productos p
  join public.inventario_categorias c on c.id = p.categoria_id
  left join public.inventario_items i on i.producto_id = p.id
  group by p.id, c.nombre;

-- ---------------------------------------------------------------------
-- 6) RLS
-- ---------------------------------------------------------------------
alter table public.inventario_categorias enable row level security;
alter table public.inventario_productos  enable row level security;
alter table public.inventario_items      enable row level security;
alter table public.inventario_movimientos enable row level security;

-- SELECT abierto al staff interno (cualquiera puede ver el catálogo)
drop policy if exists inv_cat_select on public.inventario_categorias;
create policy inv_cat_select on public.inventario_categorias for select using (auth.uid() is not null);

drop policy if exists inv_prod_select on public.inventario_productos;
create policy inv_prod_select on public.inventario_productos for select using (auth.uid() is not null);

drop policy if exists inv_item_select on public.inventario_items;
create policy inv_item_select on public.inventario_items for select using (auth.uid() is not null);

drop policy if exists inv_mov_select on public.inventario_movimientos;
create policy inv_mov_select on public.inventario_movimientos for select using (auth.uid() is not null);

-- INSERT/UPDATE/DELETE: bodega, logística y gerencia
drop policy if exists inv_cat_write on public.inventario_categorias;
create policy inv_cat_write on public.inventario_categorias for all using (
  public.my_role() in ('gerencia_general', 'jefe_bodega', 'coord_logistica', 'coord_admin_control')
);

drop policy if exists inv_prod_write on public.inventario_productos;
create policy inv_prod_write on public.inventario_productos for all using (
  public.my_role() in ('gerencia_general', 'jefe_bodega', 'coord_logistica', 'coord_admin_control')
);

drop policy if exists inv_item_write on public.inventario_items;
create policy inv_item_write on public.inventario_items for all using (
  public.my_role() in ('gerencia_general', 'jefe_bodega', 'coord_logistica', 'coord_admin_control', 'logistico_campo')
);

drop policy if exists inv_mov_insert on public.inventario_movimientos;
create policy inv_mov_insert on public.inventario_movimientos for insert with check (
  public.my_role() in ('gerencia_general', 'jefe_bodega', 'coord_logistica', 'coord_admin_control', 'logistico_campo')
);

-- =====================================================================
-- Validación:
--   select count(*) from public.inventario_categorias;  -- 9
--   select * from public.inventario_productos_resumen limit 5;
-- =====================================================================
