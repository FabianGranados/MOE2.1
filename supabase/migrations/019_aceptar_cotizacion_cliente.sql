-- =====================================================================
-- MOE · Migración 019 · Aceptación de cotización por el cliente
--
-- Permite que el cliente, desde su portal, marque "Acepto esta
-- cotización" — cambia el estado de la cotización de EN ESPERA a
-- VENDIDO sin requerir intervención del comercial.
--
-- Sólo válido si:
--   · El usuario logueado tiene role_id = 'cliente'
--   · La cotización está vinculada por NIT al cliente del usuario
--   · La cotización está finalizada y en estado EN ESPERA
--
-- El comercial verá el cambio reflejado en su pantalla. La cotización
-- ya VENDIDA luego habilita "Firmar Orden de Servicio" en el portal.
-- =====================================================================

create or replace function public.aceptar_cotizacion_como_cliente(p_cotizacion_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nit          text;
  v_cot          record;
begin
  -- Verificar que el usuario logueado es un cliente vinculado a un NIT
  v_nit := public.nit_cliente_logueado();
  if v_nit is null then
    return jsonb_build_object('ok', false, 'error', 'NO_AUTORIZADO');
  end if;

  -- Verificar cotización: pertenece al cliente, finalizada, en espera
  select * into v_cot
  from public.cotizaciones
  where id = p_cotizacion_id
    and numero_doc_id = v_nit
    and estado = 'EN ESPERA'
    and finalizado = true
  limit 1;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'error', 'COTIZACION_NO_DISPONIBLE',
      'detalle', 'Sólo puedes aceptar cotizaciones finalizadas y pendientes de tu confirmación'
    );
  end if;

  -- Cambiar estado a VENDIDO
  update public.cotizaciones
  set estado = 'VENDIDO',
      updated_at = now()
  where id = p_cotizacion_id;

  -- Registrar en historial (audit dentro de la cotización)
  insert into public.cotizacion_historial
    (cotizacion_id, campo, label, anterior, nuevo, usuario_id, usuario_nombre, ts)
  values
    (p_cotizacion_id, '_estado', 'Estado', 'EN ESPERA', 'VENDIDO',
     auth.uid(),
     (select nombre from public.usuarios where id = auth.uid()),
     now());

  return jsonb_build_object('ok', true, 'cotizacion_id', p_cotizacion_id);
end
$$;

grant execute on function public.aceptar_cotizacion_como_cliente(uuid) to authenticated;

-- =====================================================================
-- Validación:
--   select public.aceptar_cotizacion_como_cliente('<UUID_COT>');
-- =====================================================================
