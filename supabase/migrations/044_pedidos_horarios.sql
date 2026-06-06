-- =====================================================================
-- MOE · Migración 044 · Horarios de montaje/desmontaje en el pedido del cliente
--
-- ADITIVA Y SEGURA: solo agrega dos columnas jsonb opcionales a
-- public.catalogo_pedidos. No toca nada existente.
--
-- El cliente indica cuándo necesita el montaje y el desmontaje para que el
-- comercial sepa cómo cotizarle (horario abierto = franja; cerrado = hora
-- exacta, con posible recargo). Se guarda con la misma forma que usa el
-- sistema para los horarios: { fecha, hora, tipo: 'abierto'|'cerrado' }.
-- =====================================================================

alter table public.catalogo_pedidos
  add column if not exists montaje jsonb;

alter table public.catalogo_pedidos
  add column if not exists desmontaje jsonb;

comment on column public.catalogo_pedidos.montaje is
  'Horario de montaje pedido por el cliente: { fecha, hora, tipo: abierto|cerrado }. Null si no lo indicó.';
comment on column public.catalogo_pedidos.desmontaje is
  'Horario de desmontaje pedido por el cliente: { fecha, hora, tipo: abierto|cerrado }. Null si no lo indicó.';
