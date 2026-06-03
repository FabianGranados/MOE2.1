-- =====================================================================
-- MOE · Migración 034 · Días de alquiler en los items del pedido
--
-- El precio del alquiler depende de cuántos días dura (multiplicador por
-- días). El carrito del cliente ahora captura unidades Y días, así que
-- el item del pedido guarda los días para que el comercial vea lo mismo.
-- =====================================================================

alter table public.catalogo_pedido_items
  add column if not exists dias int not null default 1;
