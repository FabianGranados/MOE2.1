-- =====================================================================
-- MOE · Migración 036 · Catálogo del cliente alineado a la web Decolounge
--
-- Replica la estructura del catálogo público (decolounge.com.co):
--   · Colecciones (estilo): Lounge, LED, Rústico y Picnic, Industrial,
--     Ferias y Cócteles, Separadores de fila, Calefactores, Accesorios,
--     Pistas de baile LED.
--   · Tipo (atajos): sofas, poltronas, puffs, sillas, mesas, barras,
--     espejos, tablones, sets, otros.
--
-- NO incluye servicios subcontratados (carpas, pantallas, producción).
--
-- Siembra los productos de la web (nombre + colección + tipo) y les pega
-- la FOTO del inventario cuando el nombre coincide. Precio queda en 0
-- para que el área comercial lo cargue. Las fotos faltantes se completan
-- con calma desde la pantalla de Catálogo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Nivel "tipo" para los atajos por tipo de pieza
-- ---------------------------------------------------------------------
alter table public.catalogo_productos
  add column if not exists tipo text;

create index if not exists idx_catprod_tipo on public.catalogo_productos (tipo) where activo = true;

-- ---------------------------------------------------------------------
-- 2) Colecciones (estilo) según la web
-- ---------------------------------------------------------------------
insert into public.catalogo_colecciones (nombre, orden) values
  ('Lounge',               10),
  ('LED',                  20),
  ('Rústico y Picnic',     30),
  ('Industrial',           40),
  ('Ferias y Cócteles',    50),
  ('Separadores de fila',  60),
  ('Calefactores',         70),
  ('Accesorios',           80),
  ('Pistas de baile LED',  90)
on conflict (nombre) do nothing;

-- ---------------------------------------------------------------------
-- 3) Siembra de productos (nombre + colección + tipo), con foto del
--    inventario por coincidencia de nombre. Evita duplicados por nombre.
-- ---------------------------------------------------------------------
with web(nombre, cat, tipo) as (values
  -- Lounge
  ('Sofá Milán','lounge','sofas'),('Sofá Damasco','lounge','sofas'),('Sofá Grey','lounge','sofas'),
  ('Sofá Andalucía','lounge','sofas'),('Sofá Verona','lounge','sofas'),('Sala Milán','lounge','sofas'),
  ('Sala Andalucía','lounge','sofas'),('Poltrona Grey','lounge','poltronas'),('Poltrona Damasco','lounge','poltronas'),
  ('Puff doble Milán','lounge','puffs'),('Puff individual Milán','lounge','puffs'),('Puff doble Andalucía','lounge','puffs'),
  ('Puff individual Andalucía','lounge','puffs'),('Puff doble Grey','lounge','puffs'),('Puff individual Grey','lounge','puffs'),
  ('Mesa Milán','lounge','mesas'),('Mesa Damasco','lounge','mesas'),('Mesa Lisboa','lounge','mesas'),
  ('Mesa Mérida','lounge','mesas'),('Mesa Verona','lounge','mesas'),('Mesa Andalucía','lounge','mesas'),
  -- LED
  ('Poltrona Huevo','led','poltronas'),('Cubo LED','led','otros'),('Cubos exhibidores LED','led','otros'),
  ('Hielera LED','led','otros'),('Pedestal LED','led','otros'),('Letrero BAR','led','otros'),
  ('Letrero Happy Birthday','led','otros'),('Mesa copa alta','led','mesas'),('Mesa copa baja','led','mesas'),
  ('Puff redondo LED','led','puffs'),('Puff con baúl LED','led','puffs'),('Barra módulo curvo','led','barras'),
  ('Barra módulo lineal','led','barras'),('Barra circular','led','barras'),('Media barra circular','led','barras'),
  ('Barra media luna','led','barras'),('Barra ovalada','led','barras'),
  -- Rústico y Picnic
  ('Barra Periquera','rustico','barras'),('Backing Aquiles','rustico','otros'),('Backing circular','rustico','otros'),
  ('Backing circular con lycra','rustico','otros'),('Bombillos Ping Pong','rustico','otros'),('Butaco Hades','rustico','sillas'),
  ('Canasto rústico','rustico','otros'),('Carrete bobina bajo','rustico','otros'),('Carrete bobina alto','rustico','otros'),
  ('Escalera Candy','rustico','otros'),('Espejo rústico','rustico','espejos'),('Exhibidor Zante','rustico','otros'),
  ('Guacal Ibiza','rustico','otros'),('Guirnalda de yute','rustico','otros'),('Mantel picnic','rustico','otros'),
  ('Mesa Ikki','rustico','mesas'),('Mesa Oasis','rustico','mesas'),('Mesa Saga','rustico','mesas'),
  ('Paca de heno','rustico','otros'),('Teppe','rustico','otros'),('Parasol portátil','rustico','otros'),
  ('Pizarra decorativa','rustico','otros'),('Pizarra decorativa con marco','rustico','otros'),('Poltrona Olimpia','rustico','poltronas'),
  ('Sofá Ikki','rustico','sofas'),('Cojín en yute','rustico','otros'),('Cojín picnic','rustico','otros'),
  ('Mesa picnic','rustico','mesas'),('Set Acapulco','rustico','sets'),('Silla Acapulco','rustico','sillas'),
  ('Sofá Acapulco','rustico','sofas'),('Set Bari','rustico','sets'),
  -- Industrial
  ('Barra industrial','industrial','barras'),('Barril Holanda','industrial','otros'),('Mesa Estrella','industrial','mesas'),
  ('Mesa Fiorella','industrial','mesas'),('Mesa París','industrial','mesas'),('Set Holanda','industrial','sets'),
  ('Set Industrial','industrial','sets'),('Silla alta Estrella','industrial','sillas'),
  -- Ferias y Cócteles
  ('Sillas Auditorio','ferias','sillas'),('Sillas Gerenciales','ferias','sillas'),('Counter Roma','ferias','barras'),
  ('Barra Lisboa','ferias','barras'),('Espejo camerino Hollywood','ferias','espejos'),('Espejo Hollywood','ferias','espejos'),
  ('Lámpara Wood','ferias','otros'),('Mesa Wood','ferias','mesas'),('Mesa Wood doble','ferias','mesas'),
  ('Mesa duo Wood','ferias','mesas'),('Silla Wood','ferias','sillas'),('Silla Wood con brazos','ferias','sillas'),
  ('Poltrona California','ferias','poltronas'),('Silla Bruselas','ferias','sillas'),('Silla Bilbao','ferias','sillas'),
  ('Sillas Tiffany','ferias','sillas'),('Sillas Crossback','ferias','sillas'),('Silla barbería','ferias','sillas'),
  ('Tablón rectangular con mantel','ferias','tablones'),('Tablón rectangular con lycra','ferias','tablones'),('Tablón rectangular con spandex','ferias','tablones'),
  ('Tablón redondo con mantel','ferias','tablones'),('Tablón redondo con lycra','ferias','tablones'),('Tablón redondo con spandex','ferias','tablones'),
  ('Mesa Bilbao cóctel lycra','ferias','mesas'),('Mesa cóctel alta fórmica','ferias','mesas'),('Mesa baja fórmica','ferias','mesas'),
  ('Mesa cóctel alta vidrio','ferias','mesas'),('Escritorio Lounge','ferias','mesas'),('Mesa Londres','ferias','mesas'),
  ('Mesa Lourdes','ferias','mesas'),('Mesa Dallas','ferias','mesas'),
  -- Separadores de fila
  ('Separador de fila con cordón','separadores','otros'),('Separador de fila con reata','separadores','otros'),
  -- Calefactores
  ('Calefactores pirámide','calefactores','otros'),('Calefactor tipo hongo','calefactores','otros'),('Calefactores eléctricos','calefactores','otros'),
  -- Accesorios
  ('Atril','accesorios','otros'),('Alfombra','accesorios','otros'),('Alfombra roja','accesorios','otros'),
  ('Set Chieti','accesorios','sets'),('Base para torta','accesorios','otros'),('Matera','accesorios','otros'),
  ('Matera alta','accesorios','otros'),('Revistero','accesorios','otros'),('Rack de madera','accesorios','otros'),
  ('Rack metálico','accesorios','otros'),('Vitrina','accesorios','otros'),('Cofre','accesorios','otros')
),
col_map(cat, coleccion) as (values
  ('lounge','Lounge'),('led','LED'),('rustico','Rústico y Picnic'),('industrial','Industrial'),
  ('ferias','Ferias y Cócteles'),('separadores','Separadores de fila'),
  ('calefactores','Calefactores'),('accesorios','Accesorios')
)
insert into public.catalogo_productos (coleccion_id, nombre, tipo, precio, foto_url, activo, orden)
select
  c.id,
  w.nombre,
  w.tipo,
  0,
  (select ip.foto_url from public.inventario_productos ip
     where lower(trim(ip.nombre)) = lower(trim(w.nombre))
       and coalesce(ip.foto_url,'') <> '' limit 1),
  true,
  0
from web w
join col_map cm on cm.cat = w.cat
join public.catalogo_colecciones c on c.nombre = cm.coleccion
where not exists (
  select 1 from public.catalogo_productos cp
  where lower(trim(cp.nombre)) = lower(trim(w.nombre))
);

-- =====================================================================
-- Validación:
--   select coleccion_id, count(*) from public.catalogo_productos group by 1;
--   -- Cuántos quedaron con foto del inventario:
--   select count(*) filter (where coalesce(foto_url,'')<>'') as con_foto,
--          count(*) as total
--   from public.catalogo_productos;
-- =====================================================================
