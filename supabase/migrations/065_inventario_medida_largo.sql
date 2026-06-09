-- Agregar "largo" a las medidas del producto (mesas, barras y muebles alargados).
alter table public.inventario_productos
  add column if not exists medida_largo numeric(8,1);

-- La vista de resumen del inventario no exponía las medidas estructuradas
-- (solo el texto libre `medidas`), por eso al editar un producto aparecían
-- vacías. Se recrean incluyendo largo/alto/ancho/profundidad/diámetro.
create or replace view public.inventario_productos_resumen as
 SELECT p.id,
    p.categoria_id,
    p.nombre,
    p.codigo_base,
    p.foto_url,
    p.color,
    p.material,
    p.medidas,
    p.descripcion,
    p.activo,
    c.nombre AS categoria_nombre,
    count(i.id) FILTER (WHERE i.estado = 'disponible'::text) AS cant_disponible,
    count(i.id) FILTER (WHERE i.estado = 'en_evento'::text) AS cant_en_evento,
    count(i.id) FILTER (WHERE i.estado = 'reservado'::text) AS cant_reservado,
    count(i.id) FILTER (WHERE i.estado = 'reparacion'::text) AS cant_reparacion,
    count(i.id) FILTER (WHERE i.estado = 'danado'::text) AS cant_danado,
    count(i.id) FILTER (WHERE i.estado = 'baja'::text) AS cant_baja,
    count(i.id) FILTER (WHERE i.estado <> 'baja'::text) AS cant_activo,
    count(i.id) AS cant_total,
    p.medida_largo,
    p.medida_alto,
    p.medida_ancho,
    p.medida_profundidad,
    p.medida_diametro
   FROM inventario_productos p
     JOIN inventario_categorias c ON c.id = p.categoria_id
     LEFT JOIN inventario_items i ON i.producto_id = p.id
  GROUP BY p.id, c.nombre;
