-- =====================================================================
-- MOE · Migración 040 · Sets (paquetes) del catálogo
--
-- Un SET (ej. "Set Bilbao") es un combo que el CLIENTE ve como un solo
-- ítem con UN precio. Internamente está compuesto por piezas reales del
-- INVENTARIO (con cantidad). Para remisión/bodega el set se abre en sus
-- piezas sueltas (eso se congela en la cotización — Chunk 2).
--
-- El precio del set vive aquí (logística/bodega NO lo ven, igual que
-- catalogo_precios). Las piezas referencian inventario_productos.
-- =====================================================================

create table if not exists public.catalogo_sets (
  id            uuid primary key default uuid_generate_v4(),
  nombre        text not null,
  descripcion   text,
  precio        numeric(14,2) not null default 0,
  foto_url      text,
  coleccion_id  uuid references public.inventario_categorias(id) on delete set null,
  publicado     boolean not null default true,   -- visible al cliente
  activo        boolean not null default true,
  orden         int not null default 0,
  creado_por    uuid references public.usuarios(id),
  creado_en     timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table if not exists public.catalogo_set_items (
  id                     uuid primary key default uuid_generate_v4(),
  set_id                 uuid not null references public.catalogo_sets(id) on delete cascade,
  inventario_producto_id uuid not null references public.inventario_productos(id) on delete cascade,
  cantidad               int not null default 1 check (cantidad > 0)
);
create index if not exists idx_set_items_set on public.catalogo_set_items(set_id);

alter table public.catalogo_sets enable row level security;
alter table public.catalogo_set_items enable row level security;

-- LECTURA: mismos roles que ven precio (comercial/gerencia/contabilidad +
-- cliente). Logística/bodega NO (verán las piezas sueltas en la remisión).
drop policy if exists sets_select on public.catalogo_sets;
create policy sets_select on public.catalogo_sets for select using (
  public.my_role() in (
    'gerencia_general', 'direccion_comercial', 'asesor_comercial',
    'asistente_contable', 'contador_externo', 'coord_admin_financiero',
    'coord_admin_control', 'cliente'
  )
);

drop policy if exists set_items_select on public.catalogo_set_items;
create policy set_items_select on public.catalogo_set_items for select using (
  public.my_role() in (
    'gerencia_general', 'direccion_comercial', 'asesor_comercial',
    'asistente_contable', 'contador_externo', 'coord_admin_financiero',
    'coord_admin_control', 'cliente'
  )
);

-- ESCRITURA: comercial/gerencia arman los sets.
drop policy if exists sets_write on public.catalogo_sets;
create policy sets_write on public.catalogo_sets for all using (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
) with check (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
);

drop policy if exists set_items_write on public.catalogo_set_items;
create policy set_items_write on public.catalogo_set_items for all using (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
) with check (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
);
