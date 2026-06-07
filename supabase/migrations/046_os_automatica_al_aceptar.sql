-- =====================================================================
-- MOE · Migración 046 · La aceptación del cliente genera la OS
--
-- Antes: el cliente aceptaba la cotización (EN ESPERA → VENDIDO) y luego
-- debía esperar a que el comercial CREARA la Orden de Servicio para poder
-- llenarla y firmarla (la política os_insert sólo permite crearla a personal
-- interno).
--
-- Ahora: la misma función de aceptación —que corre con SECURITY DEFINER, es
-- decir con privilegios, sin abrir ningún hueco de RLS— crea la OS en estado
-- 'pendiente_llenar' si aún no existe. Así el cliente confirma y de inmediato
-- pasa a declarar contactos, dirección, horarios y a aceptar el contrato en
-- un solo paso, dejándole al comercial todo listo para la remisión.
--
-- Idempotente: si ya hay una OS activa (pendiente_llenar o firmada) para esa
-- cotización+versión, no crea otra.
-- =====================================================================

create or replace function public.aceptar_cotizacion_como_cliente(p_cotizacion_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_cot   record;
  v_ver   int;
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

  v_ver := coalesce(v_cot.version, 1);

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

  -- Crea la OS para que el cliente la llene de una (si no existe ya una activa).
  if not exists (
    select 1 from public.ordenes_servicio
    where cotizacion_id = p_cotizacion_id
      and cotizacion_version = v_ver
      and estado in ('pendiente_llenar', 'firmada')
  ) then
    insert into public.ordenes_servicio
      (cotizacion_id, cotizacion_version, estado, creado_por)
    values
      (p_cotizacion_id, v_ver, 'pendiente_llenar', auth.uid());
  end if;

  return jsonb_build_object('ok', true);
end
$$;

grant execute on function public.aceptar_cotizacion_como_cliente(uuid) to authenticated;
