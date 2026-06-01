-- =====================================================================
-- MOE · Migración 020 · RLS del cliente por email (multi-usuario por NIT)
--
-- Cambia el modelo de visibilidad del portal cliente:
--   ANTES: cliente@ veía TODAS las cotizaciones de SU NIT
--   AHORA: cada usuario ve SÓLO las cotizaciones donde
--          contacto_email = su email de login
--
-- Por qué: un NIT (ej. una agencia) puede tener varias personas
-- cotizando con Decolounge, hablando con distintos comerciales. Cada
-- persona debe ver sólo SUS cotizaciones, no las de sus colegas.
--
-- El vínculo de cliente (usuarios.cliente_id → clientes) se mantiene
-- para que el usuario vea SU empresa en "Mi cuenta".
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Helper: email del usuario logueado si es rol cliente
-- ---------------------------------------------------------------------
create or replace function public.email_cliente_logueado()
returns text
language sql
security definer
set search_path = public
as $$
  select lower(u.email)
  from public.usuarios u
  where u.id = auth.uid()
    and u.role_id = 'cliente'
  limit 1
$$;

comment on function public.email_cliente_logueado() is
  'Devuelve el email (en minúsculas) del usuario autenticado si tiene role_id=cliente, NULL si no.';

-- ---------------------------------------------------------------------
-- 2) Reemplazar políticas: filtrar por contacto_email en lugar de NIT
-- ---------------------------------------------------------------------

-- Cotizaciones
drop policy if exists cotizaciones_select_cliente on public.cotizaciones;
create policy cotizaciones_select_cliente on public.cotizaciones
  for select using (
    public.my_role() = 'cliente'
    and contacto_email is not null
    and lower(contacto_email) = public.email_cliente_logueado()
  );

-- Items: vía cotización del cliente
drop policy if exists cotizacion_items_select_cliente on public.cotizacion_items;
create policy cotizacion_items_select_cliente on public.cotizacion_items
  for select using (
    public.my_role() = 'cliente'
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.contacto_email is not null
        and lower(c.contacto_email) = public.email_cliente_logueado()
    )
  );

-- Pagos: vía cotización del cliente
drop policy if exists pagos_select_cliente on public.pagos;
create policy pagos_select_cliente on public.pagos
  for select using (
    public.my_role() = 'cliente'
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.contacto_email is not null
        and lower(c.contacto_email) = public.email_cliente_logueado()
    )
  );

-- Remisiones
drop policy if exists remisiones_select_cliente on public.remisiones;
create policy remisiones_select_cliente on public.remisiones
  for select using (
    public.my_role() = 'cliente'
    and finalizada = true
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.contacto_email is not null
        and lower(c.contacto_email) = public.email_cliente_logueado()
    )
  );

-- Addendums de remisión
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
        and c.contacto_email is not null
        and lower(c.contacto_email) = public.email_cliente_logueado()
    )
  );

-- OS: el cliente ve OS de cotizaciones a su email
drop policy if exists os_select_cliente on public.ordenes_servicio;
create policy os_select_cliente on public.ordenes_servicio
  for select using (
    public.my_role() = 'cliente'
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.contacto_email is not null
        and lower(c.contacto_email) = public.email_cliente_logueado()
    )
  );

drop policy if exists os_update_cliente on public.ordenes_servicio;
create policy os_update_cliente on public.ordenes_servicio
  for update using (
    public.my_role() = 'cliente'
    and estado = 'pendiente_llenar'
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.contacto_email is not null
        and lower(c.contacto_email) = public.email_cliente_logueado()
    )
  );

-- Clientes: la lectura del propio cliente sigue por cliente_id directo
-- (no por NIT, así si dos clientes tienen NITs duplicados raros no se mezclan)
drop policy if exists clientes_select_cliente on public.clientes;
create policy clientes_select_cliente on public.clientes
  for select using (
    public.my_role() = 'cliente'
    and id = (
      select cliente_id from public.usuarios where id = auth.uid() limit 1
    )
  );

-- ---------------------------------------------------------------------
-- 3) Actualizar aceptar_cotizacion_como_cliente para usar email
-- ---------------------------------------------------------------------
create or replace function public.aceptar_cotizacion_como_cliente(p_cotizacion_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_cot   record;
begin
  v_email := public.email_cliente_logueado();
  if v_email is null then
    return jsonb_build_object('ok', false, 'error', 'NO_AUTORIZADO');
  end if;

  select * into v_cot
  from public.cotizaciones
  where id = p_cotizacion_id
    and contacto_email is not null
    and lower(contacto_email) = v_email
    and estado = 'EN ESPERA'
    and finalizado = true
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'COTIZACION_NO_DISPONIBLE');
  end if;

  update public.cotizaciones
  set estado = 'VENDIDO', updated_at = now()
  where id = p_cotizacion_id;

  insert into public.cotizacion_historial
    (cotizacion_id, campo, label, anterior, nuevo, usuario_id, usuario_nombre, ts)
  values
    (p_cotizacion_id, '_estado', 'Estado', 'EN ESPERA', 'VENDIDO',
     auth.uid(),
     (select nombre from public.usuarios where id = auth.uid()),
     now());

  return jsonb_build_object('ok', true);
end
$$;

-- =====================================================================
-- Validación:
--   select public.email_cliente_logueado();
--   -- Como cliente: debe devolver tu email
-- =====================================================================
