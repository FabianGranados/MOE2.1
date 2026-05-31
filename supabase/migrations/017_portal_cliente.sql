-- =====================================================================
-- MOE · Migración 017 · Portal del Cliente
--
-- Habilita un dashboard mínimo para usuarios con rol 'cliente' que les
-- permite ver SUS cotizaciones, pagos y datos básicos sin tocar nada del
-- app interno. El sistema sigue funcionando sin invitar a clientes —
-- el portal es 100% opcional para el cliente final.
--
-- Cambios:
--   1. usuarios.cliente_id    → FK opcional a public.clientes (sólo se llena
--                               cuando rol='cliente'; el sistema lo usa para
--                               saber QUÉ cliente ve ese login)
--   2. Helper nit_cliente_logueado()  → devuelve el NIT del cliente vinculado
--                                       al usuario autenticado (NULL si no es
--                                       rol cliente o no está vinculado)
--   3. Políticas RLS adicionales:
--      · cotizaciones.SELECT donde numero_doc_id = nit_cliente_logueado()
--      · cotizacion_items.SELECT vía cotización del cliente
--      · pagos.SELECT vía cotización del cliente
--      · remisiones.SELECT vía cotización del cliente (sólo finalizadas)
--      · clientes.SELECT restringido a su propia fila para rol 'cliente'
--
-- Las políticas existentes para los otros roles NO se tocan; estas son
-- aditivas. Postgres aplica OR entre policies para SELECT, así que el
-- cliente sólo ve lo suyo, los demás roles siguen igual.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Columna cliente_id en usuarios
-- ---------------------------------------------------------------------
alter table public.usuarios
  add column if not exists cliente_id uuid references public.clientes(id) on delete set null;

create index if not exists idx_usuarios_cliente
  on public.usuarios (cliente_id)
  where cliente_id is not null;

comment on column public.usuarios.cliente_id is
  'Sólo se llena cuando role_id = ''cliente''. Vincula al usuario auth con su fila en clientes para que el portal le muestre su info.';

-- ---------------------------------------------------------------------
-- 2) Helper: NIT del cliente logueado
--    SECURITY DEFINER → evade RLS para hacer el lookup interno.
-- ---------------------------------------------------------------------
create or replace function public.nit_cliente_logueado()
returns text
language sql
security definer
set search_path = public
as $$
  select c.numero_doc
  from public.usuarios u
  join public.clientes c on c.id = u.cliente_id
  where u.id = auth.uid()
    and u.role_id = 'cliente'
  limit 1
$$;

comment on function public.nit_cliente_logueado() is
  'Devuelve el NIT del cliente vinculado al usuario autenticado, o NULL si no aplica. Usada por las RLS del portal cliente.';

-- ---------------------------------------------------------------------
-- 3) Políticas RLS aditivas para rol 'cliente'
-- ---------------------------------------------------------------------

-- cotizaciones: ve las que tienen su NIT como numero_doc_id
drop policy if exists cotizaciones_select_cliente on public.cotizaciones;
create policy cotizaciones_select_cliente on public.cotizaciones
  for select using (
    public.my_role() = 'cliente'
    and numero_doc_id is not null
    and numero_doc_id = public.nit_cliente_logueado()
  );

-- items: vía cotización del cliente
drop policy if exists cotizacion_items_select_cliente on public.cotizacion_items;
create policy cotizacion_items_select_cliente on public.cotizacion_items
  for select using (
    public.my_role() = 'cliente'
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.numero_doc_id = public.nit_cliente_logueado()
    )
  );

-- pagos: vía cotización del cliente
drop policy if exists pagos_select_cliente on public.pagos;
create policy pagos_select_cliente on public.pagos
  for select using (
    public.my_role() = 'cliente'
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.numero_doc_id = public.nit_cliente_logueado()
    )
  );

-- remisiones: sólo finalizadas (no le mostramos borradores en preparación)
drop policy if exists remisiones_select_cliente on public.remisiones;
create policy remisiones_select_cliente on public.remisiones
  for select using (
    public.my_role() = 'cliente'
    and finalizada = true
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.numero_doc_id = public.nit_cliente_logueado()
    )
  );

-- addendums de remisión: vía remisión visible
drop policy if exists remision_addendum_select_cliente on public.remision_addendum;
create policy remision_addendum_select_cliente on public.remision_addendum
  for select using (
    public.my_role() = 'cliente'
    and exists (
      select 1
      from public.remisiones r
      join public.cotizaciones c on c.id = r.cotizacion_id
      where r.id = remision_id
        and r.finalizada = true
        and c.numero_doc_id = public.nit_cliente_logueado()
    )
  );

-- clientes: el rol cliente sólo ve su propia fila
drop policy if exists clientes_select_cliente on public.clientes;
create policy clientes_select_cliente on public.clientes
  for select using (
    public.my_role() = 'cliente'
    and numero_doc = public.nit_cliente_logueado()
  );

-- =====================================================================
-- Vinculación del usuario de prueba
-- =====================================================================
-- DESPUÉS de correr esta migración, vincula cliente@decolounge.com.co a un
-- cliente real ejecutando ESTE bloque (reemplaza el NIT):
--
--   update public.usuarios
--   set cliente_id = (
--     select id from public.clientes where numero_doc = '<<NIT_AQUI>>'
--   )
--   where email = 'cliente@decolounge.com.co';
--
-- Validar:
--   select email, role_id, cliente_id from public.usuarios where role_id='cliente';
--   select public.nit_cliente_logueado();  -- corriendo logueado como cliente@
-- =====================================================================
