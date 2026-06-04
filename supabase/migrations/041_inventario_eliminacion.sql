-- =====================================================================
-- MOE · Migración 041 · Política de eliminación en inventario
--
-- Decisión (Fabián): solo GERENCIA + CAC pueden eliminar/dar de baja en
-- inventario. Bodega y logística NO (anti-fraude). Los productos NO se
-- borran físicamente: se DAN DE BAJA (activo=false), reversible y con
-- historial. Los sets sí se borran (no tienen serial/historial propio).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Productos: quitar el DELETE para todos; dejar insert/update al staff
--    de inventario. (Antes: 'for all' permitía borrar a bodega/logística.)
-- ---------------------------------------------------------------------
drop policy if exists inv_prod_write on public.inventario_productos;

create policy inv_prod_insert on public.inventario_productos for insert with check (
  public.my_role() in ('gerencia_general', 'jefe_bodega', 'coord_logistica', 'coord_admin_control')
);
create policy inv_prod_update on public.inventario_productos for update using (
  public.my_role() in ('gerencia_general', 'jefe_bodega', 'coord_logistica', 'coord_admin_control')
);
-- (Sin policy de DELETE → nadie borra productos físicamente.)

-- ---------------------------------------------------------------------
-- 2) "Dar de baja" (activo true→false) solo gerencia + CAC, vía trigger.
--    Bodega/logística pueden editar el producto, pero NO darlo de baja.
-- ---------------------------------------------------------------------
create or replace function public.guard_baja_producto()
returns trigger
language plpgsql
as $$
begin
  if coalesce(old.activo, true) = true and coalesce(new.activo, true) = false then
    if public.my_role() not in ('gerencia_general', 'coord_admin_control') then
      raise exception 'No autorizado para dar de baja productos (solo Gerencia o CAC)';
    end if;
  end if;
  return new;
end
$$;

drop trigger if exists trg_guard_baja_producto on public.inventario_productos;
create trigger trg_guard_baja_producto
  before update on public.inventario_productos
  for each row execute function public.guard_baja_producto();

-- ---------------------------------------------------------------------
-- 3) Sets: separar permisos. Crear/editar = gerencia/dirección;
--    ELIMINAR = gerencia + CAC (acción de control).
-- ---------------------------------------------------------------------
drop policy if exists sets_write on public.catalogo_sets;

create policy sets_insert on public.catalogo_sets for insert with check (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
);
create policy sets_update on public.catalogo_sets for update using (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
);
create policy sets_delete on public.catalogo_sets for delete using (
  public.my_role() in ('gerencia_general', 'coord_admin_control')
);
