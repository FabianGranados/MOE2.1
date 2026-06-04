-- =====================================================================
-- MOE · Migración 037 · Catálogo del cliente = espejo del inventario
--
-- Decisión (Fabián): el catálogo del cliente NO es una lista aparte; es
-- un espejo del INVENTARIO. Solo se vende lo que existe; si un producto
-- se da de baja en inventario, desaparece del catálogo; si se sube uno
-- nuevo, aparece automáticamente.
--
-- El inventario NO lleva precio (bodega/logística lo manejan sin ver
-- plata). El precio vive en una CAPA APARTE (catalogo_precios) que
-- logística NUNCA puede leer (RLS). La ponen comercial/gerencia.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Capa de precios sobre el producto de inventario
-- ---------------------------------------------------------------------
create table if not exists public.catalogo_precios (
  inventario_producto_id uuid primary key references public.inventario_productos(id) on delete cascade,
  precio          numeric(14,2) not null default 0,
  publicado       boolean not null default true,   -- mostrar en el catálogo del cliente
  es_paquete      boolean not null default false,
  incluye         text,
  actualizado_por uuid references public.usuarios(id),
  actualizado_en  timestamptz not null default now()
);

alter table public.catalogo_precios enable row level security;

-- LECTURA: comercial, gerencia, contabilidad/finanzas y el cliente.
-- Logística y bodega NO (no deben ver precios).
drop policy if exists precios_select on public.catalogo_precios;
create policy precios_select on public.catalogo_precios for select using (
  public.my_role() in (
    'gerencia_general', 'direccion_comercial', 'asesor_comercial',
    'asistente_contable', 'contador_externo', 'coord_admin_financiero',
    'coord_admin_control', 'cliente'
  )
);

-- ESCRITURA: comercial/gerencia ponen el precio.
drop policy if exists precios_write on public.catalogo_precios;
create policy precios_write on public.catalogo_precios for all using (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
) with check (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
);

-- ---------------------------------------------------------------------
-- 2) Desacoplar los pedidos del catálogo viejo: ahora el item del pedido
--    referencia un producto de INVENTARIO, no de catalogo_productos.
-- ---------------------------------------------------------------------
alter table public.catalogo_pedido_items
  drop constraint if exists catalogo_pedido_items_catalogo_producto_id_fkey;

-- ---------------------------------------------------------------------
-- 3) Limpiar la siembra de la web (migración 036): ya no se usa, el
--    catálogo sale del inventario.
-- ---------------------------------------------------------------------
delete from public.catalogo_productos where tipo is not null;

-- =====================================================================
-- Validación:
--   select count(*) from public.catalogo_precios;          -- 0 al inicio
--   -- Como logística debe fallar/0 filas; como gerencia, ver filas.
-- =====================================================================
