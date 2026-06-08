-- =====================================================================
-- MOE · Migración 049 · Fix RLS: el cliente no podía FIRMAR su OS
--
-- Síntoma: al firmar desde el portal del cliente saltaba
--   "new row violates row-level security policy for table ordenes_servicio"
--
-- Causa: la política os_update_cliente se creó (en 018 y 020) sólo con
-- USING (estado = 'pendiente_llenar' ...) y SIN WITH CHECK. En PostgreSQL,
-- cuando una política de UPDATE no declara WITH CHECK, la expresión de
-- USING se aplica TAMBIÉN a la fila NUEVA. Como firmar cambia el estado a
-- 'firmada', la fila nueva dejaba de cumplir estado = 'pendiente_llenar'
-- y el UPDATE era rechazado.
--
-- El staff (os_update_interno) no chequea estado, por eso a ellos sí les
-- firmaba; sólo fallaba al cliente logueado.
--
-- Fix: recrear os_update_cliente con WITH CHECK explícito que valide la
-- pertenencia (mismo email de contacto) y permita que la fila quede en
-- 'pendiente_llenar' (guardar borrador) o 'firmada' (firmar). El USING
-- sigue exigiendo que la OS de partida esté 'pendiente_llenar', de modo
-- que una OS ya firmada/reemplazada/cancelada no se pueda volver a tocar.
-- =====================================================================

drop policy if exists os_update_cliente on public.ordenes_servicio;
create policy os_update_cliente on public.ordenes_servicio
  for update
  using (
    public.my_role() = 'cliente'
    and estado = 'pendiente_llenar'
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.contacto_email is not null
        and lower(c.contacto_email) = public.email_cliente_logueado()
    )
  )
  with check (
    public.my_role() = 'cliente'
    and estado in ('pendiente_llenar', 'firmada')
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.contacto_email is not null
        and lower(c.contacto_email) = public.email_cliente_logueado()
    )
  );

-- =====================================================================
-- Validación:
--   select polname, pg_get_expr(polwithcheck, polrelid)
--   from pg_policy
--   where polrelid = 'public.ordenes_servicio'::regclass
--     and polname = 'os_update_cliente';
--   -- with_check_expr ya NO debe ser null y debe permitir 'firmada'
-- =====================================================================
