-- =====================================================================
-- MOE · Migración 056 · Abonos con validación + carga por el comercial
--
-- Flujo: el pago se sube (comercial por WhatsApp o contabilidad), queda
-- PENDIENTE, contabilidad lo revisa contra el banco y lo APLICA (baja el
-- saldo) o lo RECHAZA. Solo los abonos 'aplicado' cuentan para el saldo.
-- El comercial solo puede subir pendientes de SUS clientes.
-- =====================================================================

alter table public.cartera_abonos
  add column if not exists estado         text not null default 'aplicado' check (estado in ('pendiente','aplicado','rechazado')),
  add column if not exists soporte        text,           -- comprobante (dataURL)
  add column if not exists subido_por_rol text,
  add column if not exists validado_por   uuid references public.usuarios(id) on delete set null,
  add column if not exists validado_en    timestamptz,
  add column if not exists motivo_rechazo text;

create index if not exists idx_cartera_abonos_estado on public.cartera_abonos (estado);

drop policy if exists cartera_abonos_update on public.cartera_abonos;
create policy cartera_abonos_update on public.cartera_abonos for update using (
  public.my_role() = any (array['gerencia_general','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo'])
);

drop policy if exists cartera_manual_select_asesor on public.cartera_manual;
create policy cartera_manual_select_asesor on public.cartera_manual for select using (
  public.my_role() = 'asesor_comercial' and comercial_id = auth.uid()
);

drop policy if exists cartera_abonos_select_asesor on public.cartera_abonos;
create policy cartera_abonos_select_asesor on public.cartera_abonos for select using (
  public.my_role() = 'asesor_comercial' and exists (
    select 1 from public.cartera_manual c where c.id = cartera_abonos.cartera_id and c.comercial_id = auth.uid()
  )
);
drop policy if exists cartera_abonos_insert_asesor on public.cartera_abonos;
create policy cartera_abonos_insert_asesor on public.cartera_abonos for insert with check (
  public.my_role() = 'asesor_comercial' and estado = 'pendiente' and exists (
    select 1 from public.cartera_manual c where c.id = cartera_id and c.comercial_id = auth.uid()
  )
);
