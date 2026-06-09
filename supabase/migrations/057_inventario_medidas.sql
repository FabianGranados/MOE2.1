-- =====================================================================
-- MOE · Migración 057 · Medidas estructuradas del producto
--
-- Cada producto puede tener alto/ancho/profundidad/diámetro (en cm). Se usan
-- solo las que aplican: una mesa redonda lleva diámetro + alto; una
-- rectangular lleva alto/ancho/profundidad. Editable por gerencia, bodega,
-- logística, CAC y —ahora también— DIRECCIÓN COMERCIAL.
-- =====================================================================

alter table public.inventario_productos
  add column if not exists medida_alto         numeric(8,1),
  add column if not exists medida_ancho        numeric(8,1),
  add column if not exists medida_profundidad  numeric(8,1),
  add column if not exists medida_diametro     numeric(8,1);

drop policy if exists inv_prod_update on public.inventario_productos;
create policy inv_prod_update on public.inventario_productos for update using (
  public.my_role() in ('gerencia_general', 'jefe_bodega', 'coord_logistica', 'coord_admin_control', 'direccion_comercial')
);
