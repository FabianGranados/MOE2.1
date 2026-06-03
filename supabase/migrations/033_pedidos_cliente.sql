-- =====================================================================
-- MOE · Migración 033 · Pedidos del cliente (autocotizador / carrito)
--
-- El cliente arma un carrito desde el catálogo y lo ENVÍA. No crea una
-- cotización directamente (eso lo hace su comercial, respetando numeración,
-- comisiones y segregación de funciones). El pedido es una SOLICITUD que
-- el comercial revisa: valida disponibilidad en la fecha y confirma
-- transporte/montaje, y luego lo convierte en cotización formal.
--
-- Estados: enviado → en_revision → convertido | rechazado
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) PEDIDOS (cabecera)
-- ---------------------------------------------------------------------
create table if not exists public.catalogo_pedidos (
  id              uuid primary key default uuid_generate_v4(),
  cliente_email   text not null,                 -- email del cliente logueado
  cliente_nombre  text,
  fecha_evento    date,                           -- tentativa
  tipo_evento     text,
  ciudad          text,
  direccion       text,
  notas           text,                           -- mensaje libre del cliente
  total_estimado  numeric(14,2) not null default 0,
  estado          text not null default 'enviado'
    check (estado in ('enviado', 'en_revision', 'convertido', 'rechazado')),
  comercial_id    uuid references public.usuarios(id),      -- a cargo (se asigna luego)
  cotizacion_id   uuid references public.cotizaciones(id),  -- al convertir
  motivo_rechazo  text,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);

create index if not exists idx_pedidos_email  on public.catalogo_pedidos (lower(cliente_email));
create index if not exists idx_pedidos_estado on public.catalogo_pedidos (estado);

-- ---------------------------------------------------------------------
-- 2) ITEMS del pedido (snapshot del catálogo al momento de enviar)
-- ---------------------------------------------------------------------
create table if not exists public.catalogo_pedido_items (
  id                   uuid primary key default uuid_generate_v4(),
  pedido_id            uuid not null references public.catalogo_pedidos(id) on delete cascade,
  catalogo_producto_id uuid references public.catalogo_productos(id) on delete set null,
  nombre               text not null,
  coleccion            text,
  es_paquete           boolean not null default false,
  incluye              text,
  foto_url             text,
  precio_unitario      numeric(14,2) not null default 0,   -- snapshot del precio
  cantidad             int not null default 1
);

create index if not exists idx_pedido_items_pedido on public.catalogo_pedido_items (pedido_id);

-- ---------------------------------------------------------------------
-- 3) RLS
-- ---------------------------------------------------------------------
alter table public.catalogo_pedidos      enable row level security;
alter table public.catalogo_pedido_items enable row level security;

-- Cabecera · el cliente ve/crea los suyos; el área comercial ve todos
drop policy if exists pedidos_select on public.catalogo_pedidos;
create policy pedidos_select on public.catalogo_pedidos for select using (
  lower(cliente_email) = public.email_cliente_logueado()
  or public.my_role() in ('gerencia_general', 'direccion_comercial', 'asesor_comercial')
);

drop policy if exists pedidos_insert_cliente on public.catalogo_pedidos;
create policy pedidos_insert_cliente on public.catalogo_pedidos for insert with check (
  public.my_role() = 'cliente'
  and lower(cliente_email) = public.email_cliente_logueado()
);

drop policy if exists pedidos_update_staff on public.catalogo_pedidos;
create policy pedidos_update_staff on public.catalogo_pedidos for update using (
  public.my_role() in ('gerencia_general', 'direccion_comercial', 'asesor_comercial')
);

-- Items · visibles/insertables si el pedido padre pertenece al cliente
drop policy if exists pedido_items_select on public.catalogo_pedido_items;
create policy pedido_items_select on public.catalogo_pedido_items for select using (
  exists (
    select 1 from public.catalogo_pedidos p
    where p.id = pedido_id
      and (lower(p.cliente_email) = public.email_cliente_logueado()
           or public.my_role() in ('gerencia_general', 'direccion_comercial', 'asesor_comercial'))
  )
);

drop policy if exists pedido_items_insert_cliente on public.catalogo_pedido_items;
create policy pedido_items_insert_cliente on public.catalogo_pedido_items for insert with check (
  public.my_role() = 'cliente'
  and exists (
    select 1 from public.catalogo_pedidos p
    where p.id = pedido_id
      and lower(p.cliente_email) = public.email_cliente_logueado()
  )
);

-- =====================================================================
-- Validación:
--   select count(*) from public.catalogo_pedidos;
-- =====================================================================
