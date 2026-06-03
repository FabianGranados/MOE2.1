-- =====================================================================
-- 018 · Policies de DELETE para rutas y paradas
--
-- Faltaban las policies de DELETE: por eso no se podían quitar carros
-- ni paradas (RLS bloqueaba el borrado en silencio).
-- El FK rutas_paradas.ruta_id es ON DELETE CASCADE, así que borrar la
-- ruta arrastra sus paradas.
-- =====================================================================

drop policy if exists rutas_delete on public.rutas;
create policy rutas_delete on public.rutas
  for delete
  using (my_role() = any (array['gerencia_general','coord_logistica','jefe_bodega']));

drop policy if exists paradas_delete on public.rutas_paradas;
create policy paradas_delete on public.rutas_paradas
  for delete
  using (my_role() = any (array['gerencia_general','coord_logistica','jefe_bodega']));
