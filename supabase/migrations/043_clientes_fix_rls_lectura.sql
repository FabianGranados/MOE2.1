-- =====================================================================
-- MOE · Migración 043 · Cerrar fuga de lectura de clientes
--
-- PROBLEMA: la tabla public.clientes tenía DOS políticas SELECT que se
-- combinan con OR:
--   · clientes_select          → using (auth.uid() is not null)   ← demasiado
--     amplia: cualquier usuario autenticado, INCLUIDO un cliente, podía leer
--     TODOS los clientes (NIT, contactos, representante legal, crédito).
--   · clientes_select_cliente  → un cliente solo ve el suyo (correcta)
--
-- Como se suman, el cliente pasaba por la primera y veía todo. Esta migración
-- restringe clientes_select al personal interno (rol != 'cliente'), dejando a
-- los clientes únicamente con clientes_select_cliente (su propia fila).
--
-- Seguro: el personal interno conserva acceso total; los clientes solo ven lo
-- suyo; los anónimos, nada.
-- =====================================================================

drop policy if exists clientes_select on public.clientes;

create policy clientes_select on public.clientes for select using (
  auth.uid() is not null and public.my_role() <> 'cliente'
);
