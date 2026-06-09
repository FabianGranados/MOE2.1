export const ROLES = {
  gerencia_general:       { label: 'Gerencia General',              short: 'Gerencia',       accent: 'bg-stone-900' },
  coord_admin_financiero: { label: 'Coord. Admin. y Financiero',    short: 'Financiera',     accent: 'bg-emerald-700' },
  coord_admin_control:    { label: 'Coord. Admin. de Control',      short: 'Control',        accent: 'bg-amber-700' },
  direccion_comercial:    { label: 'Dirección Comercial',           short: 'Dir. Comercial', accent: 'bg-rose-600' },
  asesor_comercial:       { label: 'Asesor Comercial',              short: 'Asesor',         accent: 'bg-pink-500' },
  asistente_contable:     { label: 'Asistente Contable',            short: 'Contable',       accent: 'bg-violet-600' },
  jefe_bodega:            { label: 'Jefe de Bodega',                short: 'Bodega',         accent: 'bg-orange-600' },
  coord_logistica:        { label: 'Coord. Logística',              short: 'Logística',      accent: 'bg-sky-600' },
  rrhh_sst:               { label: 'RRHH / SST',                    short: 'RRHH',           accent: 'bg-teal-600' },
  contador_externo:       { label: 'Contador Externo',              short: 'Contador',       accent: 'bg-indigo-600' },
  cliente:                { label: 'Cliente',                       short: 'Cliente',        accent: 'bg-stone-500' }
};

// Usuarios DEMO (modo localStorage). En modo Supabase los usuarios reales
// viven en la base de datos y estos solo sirven como credenciales de prueba
// visibles en la pantalla de login.
export const USUARIOS = [
  { id: 'u1', nombre: 'Fabian Granados', email: 'admin@decolounge.com.co',          password: 'demo1234', rol: 'gerencia_general',    alias: 'FABIAN' },
  { id: 'u2', nombre: 'Johanna Lugo',    email: 'johanna.lugo.pinzon@gmail.com',    password: 'demo1234', rol: 'direccion_comercial', alias: 'JOHANNA' },
  { id: 'u3', nombre: 'Ammy Castro',     email: 'asesor1@decolounge.com.co',        password: 'demo1234', rol: 'asesor_comercial',    alias: 'AMMY' }
];

export const ESTADOS_META = {
  'EN ESPERA': { color: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30', dot: 'bg-amber-500' },
  'VENDIDO':   { color: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30', dot: 'bg-emerald-500' },
  'PERDIDO':   { color: 'bg-red-100 text-red-700 border-red-300 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30', dot: 'bg-red-500' }
};
export const ESTADOS = Object.keys(ESTADOS_META);

export const TIPO_EVENTO = ['SOCIAL', 'EMPRESARIAL', 'CORPORATIVO', 'MATRIMONIO', '15 AÑOS', 'CUMPLEAÑOS', 'BAUTIZO', 'FERIA'];
export const FORMAS_PAGO = ['CONTADO', 'CREDICONTADO', 'CREDITO'];
export const CATEGORIAS = ['Mobiliario', 'Mantelería', 'Iluminación', 'Decoración', 'Servicios', 'Otros'];

export const TIPOS_DOCUMENTO_COTIZACION = [
  { key: 'COTIZACION', label: 'Cotización',        sub: 'Con IVA 19%', icon: '📄' },
  { key: 'REMISION',   label: 'Remisión comercial', sub: 'Sin IVA',    icon: '📋' }
];

export const TIPOS_PERSONA = [
  { key: 'JURIDICA',   label: 'Jurídica',          docs: ['NIT'] },
  { key: 'NATURAL',    label: 'Natural',           docs: ['CC'] },
  { key: 'EXTRANJERA', label: 'Extranjera',        docs: ['CE', 'PASAPORTE'] }
];

export const TIPOS_DOCUMENTO_ID = {
  NIT:       { label: 'NIT',                      hint: 'Número de identificación tributaria' },
  CC:        { label: 'Cédula de ciudadanía',     hint: null },
  CE:        { label: 'Cédula de extranjería',    hint: null },
  PASAPORTE: { label: 'Pasaporte',                hint: null }
};

// Tipo de cliente — sirve para que el comercial sepa con quién trata y para
// segmentar. Conserva los 4 valores históricos verbatim (Hotel, Agencia de
// Eventos, Planeador, Cliente Final) para no romper datos ya guardados, y
// agrega categorías reales del sector de eventos/alquiler.
export const TIPOS_CLIENTE = [
  'Agencia de Eventos',
  'Planeador',
  'Wedding / Bodas',
  'Hotel',
  'Centro de Convenciones / Salón de Eventos',
  'Club Social',
  'Restaurante',
  'Catering / Banquetes',
  'Productora / BTL / Publicidad',
  'Empresa / Corporativo',
  'Entidad Pública',
  'Institución Educativa',
  'Floristería / Decoración',
  'Cliente Final',
  'Otro'
];

// Tipos de documento — lista ÚNICA usada tanto en el autorregistro del cliente
// como en el registro que hace el comercial. NIT = empresa (lleva dígito de
// verificación, que se calcula solo); el resto = persona natural (adultos).
export const TIPOS_DOCUMENTO = [
  'NIT',
  'Cédula de ciudadanía',
  'Cédula de extranjería',
  'Pasaporte',
  'PPT'
];

export const TEXTO_LEGAL_REMISION =
  'Documento no válido como factura. El precio aquí expresado NO incluye IVA ni retenciones. En caso de requerir cuenta de cobro, los impuestos se cobrarán aparte.';

// Políticas y condiciones que se imprimen al pie de toda COTIZACIÓN, para
// que el cliente las tenga claras antes de confirmar.
export const POLITICAS_COTIZACION = [
  {
    titulo: 'Horario de montaje y desmontaje',
    texto: 'Estos valores corresponden al montaje y desmontaje de lunes a sábado, en el horario de 10:00 a.m. a 4:00 p.m. Cualquier montaje o desmontaje fuera de este horario, o en horario cerrado, generará horas extras. Le solicitamos confirmar el valor adicional con su asesora comercial.'
  },
  {
    titulo: 'Cancelación',
    texto: 'Una vez realizada la reserva, en caso de cancelación se aplicará una penalidad del 30% sobre el valor total del alquiler. Por favor, confirme su pedido antes de realizar el abono, ya que este no será reembolsable.'
  },
  {
    titulo: 'Forma de pago y vigencia',
    texto: 'Se requiere el 100% del pago antes de la entrega. El servicio está sujeto a confirmación de disponibilidad. La cotización es válida por 15 días a partir de la fecha de emisión.'
  }
];

export const FRANJAS = { manana: 'Mañana (9am - 12pm)', tarde: 'Tarde (1pm - 4pm)' };

// Horario de oficina para montaje/desmontaje. Si el montaje/desmontaje queda
// en horario CERRADO o FUERA de esta franja, el sistema sugiere cobrar horas
// extras. (Editable acá según la operación.)
export const HORARIO_OFICINA = { inicio: '09:00', fin: '16:00' };
// Valor sugerido por defecto de las horas extras (el comercial puede ajustarlo).
export const COSTO_HORA_EXTRA_SUGERIDO = 150000;

// Gastos: monto a partir del cual un pago, además de CAC, requiere
// aprobación de Gerencia (segunda firma). Hasta este tope basta CAC + Financiera.
export const UMBRAL_APROBACION_GERENCIA = 10_000_000;

export const MOTIVOS_PERDIDA = [
  'Precio alto', 'Fecha no disponible', 'Cambio de fecha', 'Eligió otro proveedor',
  'No respondió', 'Cambio de plan', 'Presupuesto cancelado', 'Otro'
];

export const METODOS_PAGO = ['Transferencia', 'Efectivo', 'Tarjeta', 'Cheque'];
export const BANCOS = [
  'BANCOLOMBIA DECO', 'BANCOLOMBIA LOGIQ',
  'DAVIVIENDA DECO', 'DAVIVIENDA LOGIQ',
  'B-REVE DECO', 'B-REVE LOGIQ',
  'NEQUI', 'DAVIPLATA', 'OTRO'
];

export const AVISO_PAGO_OTRO_BANCO =
  'Si el pago viene de otro banco puede tardar entre 24 y 72 horas en reflejarse.';

export const PRODUCTOS_INICIAL = [
  { id: 'p1', codigo: 'MESA-RED-2M', nombre: 'Mesa redonda 2mts x 80cm con mantel negro', categoria: 'Mobiliario', precio: 65000, stock: 40, foto: '', activo: true },
  { id: 'p2', codigo: 'CAMINO-DOR', nombre: 'Camino dorado sobre mesa', categoria: 'Mantelería', precio: 10000, stock: 80, foto: '', activo: true },
  { id: 'p3', codigo: 'SILLA-TIF', nombre: 'Silla Tiffany dorada con cojín blanco', categoria: 'Mobiliario', precio: 8000, stock: 300, foto: '', activo: true },
  { id: 'p4', codigo: 'LUZ-LED', nombre: 'Iluminación LED decorativa', categoria: 'Iluminación', precio: 45000, stock: 15, foto: '', activo: true },
  { id: 'p5', codigo: 'SERV-TRANS', nombre: 'Servicio de Transporte en Bogotá', categoria: 'Servicios', precio: 200000, stock: null, foto: '', activo: true }
];

export const RANGOS_COMISION_DEFAULT = [
  { hasta: 5000000, porcentaje: 5 },
  { hasta: 10000000, porcentaje: 8 },
  { hasta: Infinity, porcentaje: 10 }
];

export const LABELS_CAMPOS = {
  direccion: 'Dirección',
  ciudad: 'Ciudad',
  mapsUrl: 'Link Maps',
  'horarioEvento.tipo': 'Tipo de horario',
  'horarioEvento.franja': 'Franja horario',
  'horarioEvento.hora': 'Hora exacta',
  'montaje.fecha': 'Fecha montaje',
  'montaje.tipo': 'Tipo montaje',
  'montaje.franja': 'Franja montaje',
  'montaje.hora': 'Hora montaje',
  'desmontaje.fecha': 'Fecha desmontaje',
  'desmontaje.tipo': 'Tipo desmontaje',
  'desmontaje.franja': 'Franja desmontaje',
  'desmontaje.hora': 'Hora desmontaje'
};

export const REGLAS_PAGO = {
  CONTADO: 'Pago del 100% antes del evento',
  CREDICONTADO: 'Anticipo 50% + 50% día del evento',
  CREDITO: 'Pago posterior al evento'
};
