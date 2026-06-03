-- =====================================================================
-- MOE · Migración 035 · Cabecera del cliente + ruteo de pedidos
--
-- Regla híbrida (decisión Fabián):
--   1) Cliente CON cabecera (comercial a cargo asignado): su pedido se
--      rutea AUTOMÁTICO a ese comercial. No puede desviarlo.
--   2) Cliente SIN cabecera (se registró solo): elige a quién enviar
--      desde un selector; si no elige, cae al "pozo común".
--
-- Anti-fraude:
--   · Sólo Dirección Comercial y Gerencia asignan/cambian la cabecera.
--   · Un cliente con cabecera no puede redirigir su pedido a otro comercial
--     (un trigger BEFORE INSERT fuerza el comercial_id a su cabecera).
--   · Bandeja segmentada por RLS: el asesor ve los suyos + el pozo común;
--     Dirección y Gerencia ven todo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Cabecera: comercial a cargo del cliente
-- ---------------------------------------------------------------------
alter table public.clientes
  add column if not exists asesor_id uuid references public.usuarios(id);

create index if not exists idx_clientes_asesor on public.clientes (asesor_id);

-- ---------------------------------------------------------------------
-- 2) Listado de comerciales disponibles (para el selector del cliente y
--    para asignar cabecera). SECURITY DEFINER: lo puede leer hasta el
--    rol 'cliente' sin abrir toda la tabla usuarios.
-- ---------------------------------------------------------------------
create or replace function public.comerciales_disponibles()
returns table (id uuid, nombre text)
language sql
security definer
set search_path = public
as $$
  select u.id, u.nombre
  from public.usuarios u
  where u.activo = true
    and u.role_id in ('asesor_comercial', 'direccion_comercial')
  order by u.nombre
$$;

grant execute on function public.comerciales_disponibles() to authenticated;

-- ---------------------------------------------------------------------
-- 3) Cabecera del cliente logueado (para mostrar "Te atiende: X")
-- ---------------------------------------------------------------------
create or replace function public.mi_cabecera()
returns table (id uuid, nombre text)
language sql
security definer
set search_path = public
as $$
  select a.id, a.nombre
  from public.usuarios u
  join public.clientes c on c.id = u.cliente_id
  join public.usuarios a on a.id = c.asesor_id
  where u.id = auth.uid()
  limit 1
$$;

grant execute on function public.mi_cabecera() to authenticated;

-- ---------------------------------------------------------------------
-- 4) Trigger: rutear el pedido a la cabecera (si existe).
--    Si el cliente tiene cabecera, su comercial_id manda y no se puede
--    desviar. Si no tiene, se respeta lo que eligió (puede ser NULL = pozo).
-- ---------------------------------------------------------------------
create or replace function public.pedido_set_cabecera()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cabecera uuid;
begin
  select c.asesor_id into v_cabecera
  from public.usuarios u
  join public.clientes c on c.id = u.cliente_id
  where u.id = auth.uid()
  limit 1;

  if v_cabecera is not null then
    new.comercial_id := v_cabecera;   -- la cabecera manda
  end if;

  return new;
end
$$;

drop trigger if exists trg_pedido_cabecera on public.catalogo_pedidos;
create trigger trg_pedido_cabecera
  before insert on public.catalogo_pedidos
  for each row execute function public.pedido_set_cabecera();

-- ---------------------------------------------------------------------
-- 5) Trigger anti-fraude: sólo Dirección/Gerencia cambian la cabecera.
--    Contabilidad/Financiera pueden editar el cliente pero NO reasignar
--    la cartera.
-- ---------------------------------------------------------------------
create or replace function public.clientes_guard_cabecera()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.asesor_id is distinct from old.asesor_id
     and public.my_role() not in ('gerencia_general', 'direccion_comercial') then
    raise exception 'Sólo Dirección Comercial o Gerencia pueden asignar el comercial a cargo (cabecera)';
  end if;
  return new;
end
$$;

drop trigger if exists trg_clientes_guard_cabecera on public.clientes;
create trigger trg_clientes_guard_cabecera
  before update on public.clientes
  for each row execute function public.clientes_guard_cabecera();

-- ---------------------------------------------------------------------
-- 6) RLS de la bandeja: asesor ve los suyos + el pozo común;
--    Dirección/Gerencia ven todo; el cliente ve los suyos.
-- ---------------------------------------------------------------------
drop policy if exists pedidos_select on public.catalogo_pedidos;
create policy pedidos_select on public.catalogo_pedidos for select using (
  lower(cliente_email) = public.email_cliente_logueado()
  or public.my_role() in ('gerencia_general', 'direccion_comercial')
  or (public.my_role() = 'asesor_comercial'
      and (comercial_id = auth.uid() or comercial_id is null))
);

-- UPDATE: Dirección/Gerencia sobre cualquiera; el asesor sobre los suyos
-- o los del pozo (al convertir/rechazar los "reclama"). Sin WITH CHECK
-- explícito, el asesor no puede dejar el pedido apuntando a otro comercial.
drop policy if exists pedidos_update_staff on public.catalogo_pedidos;
create policy pedidos_update_staff on public.catalogo_pedidos for update using (
  public.my_role() in ('gerencia_general', 'direccion_comercial')
  or (public.my_role() = 'asesor_comercial'
      and (comercial_id = auth.uid() or comercial_id is null))
);

-- ---------------------------------------------------------------------
-- 7) El historial del cliente debe aceptar inserts de Dirección Comercial
--    (asigna cabecera). Antes sólo lo escribían los roles de crédito.
-- ---------------------------------------------------------------------
drop policy if exists clientes_credito_hist_insert on public.clientes_credito_historial;
create policy clientes_credito_hist_insert on public.clientes_credito_historial
  for insert with check (
    public.my_role() in (
      'gerencia_general',
      'direccion_comercial',
      'asistente_contable',
      'contador_externo',
      'coord_admin_control',
      'coord_admin_financiero'
    )
  );

-- =====================================================================
-- Validación:
--   select * from public.comerciales_disponibles();
--   -- Como cliente logueado:
--   select * from public.mi_cabecera();
-- =====================================================================
