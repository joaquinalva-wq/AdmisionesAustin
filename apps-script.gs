/*************************************************************************
 * AUSTIN EBS — ADMISIONES · Apps Script
 *
 * Copia de referencia del script que vive en script.google.com.
 * Si se edita allá, actualizar también este archivo (y al revés).
 *
 * Pegar TODO el contenido de este archivo reemplazando el código actual,
 * y después crear una NUEVA VERSIÓN de la implementación existente.
 * Guardar no alcanza: la URL /exec sigue sirviendo la versión publicada.
 *************************************************************************/

/************************
 * CONFIGURACIÓN SIMPLE *
 ************************/
const SENDER_NAME   = 'Laura Unamuno (Admisiones Austin EBS)';
const SENDER_EMAIL  = 'admisiones@austinebs-ah.edu.ar'; // Ideal: alias configurado en Gmail
const CALENDAR_LINK = 'https://calendar.app.google/WrfYGGSiRH3smkxL8'; // Link público para reservar cita

// Logo del colegio para los mails. Gmail bloquea imágenes embebidas en base64,
// por eso se referencia por URL desde el sitio de admisiones.
const MAIL_LOGO = 'https://admisionesaustin.com.ar/logo-email.png';

// Marca de versión: sirve para confirmar que la implementación se publicó.
// Al abrir la URL del script con ?action=ping tiene que aparecer este valor.
const API_VERSION = '2026-12-28-v13-bloqueos';

// ── Calendario ────────────────────────────────────────────────
const CAL_ADMISIONES        = 'admisiones@austinebs-ah.edu.ar';
const LUGAR_ENTREVISTA      = 'Planta alta de High School — Austin EBS';
const DURACION_ENTREVISTA_MIN = 60;

// La duración real la configura el panel: viaja por la hoja de Disponibilidad igual que
// la anticipación. La constante de arriba es sólo el valor de arranque, para cuando la
// hoja todavía no tiene la fila.
// Se memoiza porque cada ejecución del script es un runtime nuevo: una sola lectura de
// la hoja por pedido, aunque se cree más de un evento.
let _duracionMin = 0;
function duracionEntrevista_() {
  if (!_duracionMin) {
    try {
      _duracionMin = parseInt((getDisponibilidad_().params || {}).duracion, 10) || DURACION_ENTREVISTA_MIN;
    } catch (_) {
      // Si la planilla no se puede leer, el evento se crea igual con la duración de
      // arranque: mejor un evento de 60 minutos que ningún evento.
      _duracionMin = DURACION_ENTREVISTA_MIN;
    }
  }
  return _duracionMin;
}

// ── Mails automáticos por trigger ─────────────────────────────
// El panel de admisiones ya manda su propio mail cuando se mueve la ficha a
// "Entrevistado". Si además lo mandara el trigger, la familia recibiría el
// mismo mail dos veces. Por eso el post-entrevista automático queda apagado:
// la fuente de verdad es el panel.
//
// Desde 2026-09-23 el recordatorio también lo manda el panel, con la plantilla
// "Recordatorio de entrevista" que edita el equipo y mirando las entrevistas
// realmente agendadas. El trigger de acá mandaba un texto fijo, no editable, y
// sólo a las familias que reservaron por el formulario público: dejarlo prendido
// significaba un segundo mail para esas familias. Queda apagado por eso.
const RECORDATORIO_AUTOMATICO   = false;
const POST_ENTREVISTA_AUTOMATICO = false;

// ── Camino B: decisión de Dirección General por mail ──────────
// Firestore compartido con el panel de admisiones y el sistema EOE.
const DG_FS_PROJECT = 'eoe-aebs';
const DG_FS_BASE    = 'https://firestore.googleapis.com/v1/projects/' + DG_FS_PROJECT + '/databases/(default)/documents';
const DG_FS_COL     = 'dg-decisiones';
// El secreto para firmar los botones vive en Propiedades del script (no en el código):
// Configuración del proyecto → Propiedades del script → DG_SECRET = (texto largo al azar).

// ── Hojas (el script las crea solo si no existen) ─────────────
const SHEET_TURNOS   = 'Turnos';
const SHEET_BLOQUEOS = 'Bloqueos';
const SHEET_DISP     = 'Disponibilidad';
const SHEET_TPL      = 'Plantillas';

const COLS_TURNOS   = ['ID','Fecha','Hora','AlumnoId','Alumno','Padre','Email','Tel','Curso','Estado','Creado'];
const COLS_BLOQUEOS = ['Fecha','Hora','Motivo','Creado'];
const COLS_DISP     = ['Clave','Horas','Actualizado'];
const COLS_TPL      = ['Clave','Asunto','Cuerpo','Actualizado'];
// Parámetros del calendario que también tiene que ver una familia sin login. Van en
// la hoja de Disponibilidad, una fila cada uno, con un número en la columna Horas.
const PARAMS_DISP   = ['anticipacion','semanas','duracion'];

/****************************************
 * MAPEO DE COLUMNAS (Sheet del Form)   *
 * A=1 ... D=4 ... I=9 ... O=15 ... P=16
 ****************************************/
const COL = {
  TIMESTAMP: 1, // "Marca temporal" (A)
  TELEFONO: 2,  // "Teléfono" (B)
  POSTULANTE_NOMBRE: 4, // "Nombre del postulante-Hijo/a" (D)
  PADRE_NOMBRE: 9, // "Nombre y apellido de Madre-Padre-Tutor" (I)
  EMAIL2: 15, // "Dirección de correo electrónico" (O) -> destinatario
  ESTADO_P: 16 // "Observaciones de la entrevista" (P) -> USADA COMO ESTADO
};

/*******************************************************************
 * FECHAS Y HORAS — el problema más importante que resuelve esta   *
 * versión.                                                        *
 *                                                                 *
 * appendRow() deja que Sheets interprete el texto: "2026-08-30" se *
 * guarda como fecha y "14:30" como hora. Al leerlas vuelven como   *
 * objetos Date, y el panel las compara contra texto plano. Ninguna *
 * comparación daba verdadera: los horarios ocupados no se marcaban *
 * (se podía reservar dos veces el mismo turno), los bloqueos no se *
 * respetaban y los dos triggers automáticos no disparaban nunca.   *
 *                                                                 *
 * Se arregla por los dos lados: al escribir se fuerza formato      *
 * texto, y al leer se normaliza igual. Lo segundo también repara   *
 * las filas viejas que ya quedaron guardadas como fecha.           *
 *******************************************************************/

/** Zona horaria de la planilla. Con esta se leen bien las fechas guardadas. */
function tz_() {
  try {
    return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() ||
           'America/Argentina/Buenos_Aires';
  } catch (_) { return 'America/Argentina/Buenos_Aires'; }
}

/** Devuelve siempre "yyyy-MM-dd", venga texto o venga un Date de la planilla. */
function aFecha_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  const s = String(v == null ? '' : v).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : s;
}

/** Devuelve siempre "HH:mm". El "*" (día completo bloqueado) se respeta. */
function aHora_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'HH:mm');
  const s = String(v == null ? '' : v).trim();
  if (s === '*' || s === '') return s;
  const m = s.match(/(\d{1,2}):(\d{2})/);
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : s;
}

/**
 * Agrega una fila forzando a texto las columnas indicadas, para que Sheets no
 * vuelva a convertir las fechas y horas en valores numéricos.
 */
function appendFilaTexto_(sh, fila, colsTexto) {
  const r = sh.getLastRow() + 1;
  (colsTexto || []).forEach(function (c) {
    sh.getRange(r, c).setNumberFormat('@');
  });
  sh.getRange(r, 1, 1, fila.length).setValues([fila]);
  return r;
}

/**
 * Ejecuta `fn` con la planilla reservada para esta sola ejecución.
 *
 * appendFilaTexto_ calcula "última fila + 1" y escribe ahí. Si dos pedidos entran a la
 * vez, los dos calculan LA MISMA fila y el segundo pisa al primero. Pasó de verdad:
 * Admisiones bloqueó un rango de enero, el panel mandó un pedido por día todos juntos y
 * en la hoja quedaron dos días sueltos; los demás se los seguía ofreciendo a las familias.
 * Todo lo que escriba en Bloqueos tiene que pasar por acá.
 *
 * El flush va antes de soltar el candado: sin eso el que sigue puede leer la hoja vieja.
 */
function conCandado_(fn) {
  const candado = LockService.getScriptLock();
  candado.waitLock(20000);
  try {
    const r = fn();
    SpreadsheetApp.flush();
    return r;
  } finally {
    candado.releaseLock();
  }
}

/***********************
 * UTILIDADES BÁSICAS  *
 ***********************/

/** Escapa texto que viene de las familias antes de meterlo en un mail HTML. */
function esc_(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Envía un mail.
 * El cuarto parámetro es la versión en texto plano. Antes se mandaba siempre
 * un espacio ' ', y eso es una señal clásica de spam: los filtros esperan que
 * un mail HTML traiga también su alternativa en texto. Si no se pasa, se genera
 * automáticamente a partir del HTML.
 */
function sendEmail_(to, subject, htmlBody, plainBody) {
  const texto = (plainBody && String(plainBody).trim())
    ? String(plainBody)
    : htmlAtexto_(htmlBody);
  const opts = { name: SENDER_NAME, htmlBody: htmlBody };
  // Si el alias está configurado en Gmail, usarlo:
  if (SENDER_EMAIL && SENDER_EMAIL.trim()) opts.from = SENDER_EMAIL;
  GmailApp.sendEmail(to, subject, texto || ' ', opts);
}

/** Convierte HTML a texto plano legible, para la alternativa del mail. */
function htmlAtexto_(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&mdash;/gi, '—')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// obtiene una fila completa (array) y también la hoja activa
function getRow_(row, hoja) {
  const sh = hoja || SpreadsheetApp.getActiveSheet();
  const lastCol = sh.getLastColumn();
  const values = sh.getRange(row, 1, 1, lastCol).getValues()[0];
  return { sh, values };
}

// ayuda: toma destinatario preferente (col O). Si vacío, intenta columna H (8).
function getRecipientEmail_(rowValues) {
  const emailO = (rowValues[COL.EMAIL2 - 1] || '').toString().trim();
  if (emailO) return emailO;
  // fallback opcional si quisieras: columna 8 ("Dirección de correo electrónico" anterior)
  const emailH = (rowValues[8 - 1] || '').toString().trim();
  return emailH || '';
}

/**********************************************
 * 1) MAIL AUTOMÁTICO AL LLEGAR UNA RESPUESTA *
 **********************************************/
function onFormSubmit_SendWelcome(e) {
  // --- Guardas para evitar que se ejecute "a mano" o en contexto incorrecto ---
  if (!e || !e.range || !e.namedValues) return; // solo corre en envíos reales del Form

  // Tomamos exactamente la fila recién agregada por el Form
  const sh  = e.range.getSheet();
  const row = e.range.getRow();
  const values = sh.getRange(row, 1, 1, sh.getLastColumn()).getValues()[0];

  const padre  = (values[COL.PADRE_NOMBRE - 1] || '').toString().trim();
  const alumno = (values[COL.POSTULANTE_NOMBRE - 1] || '').toString().trim();
  const to     = getRecipientEmail_(values);
  if (!to) return;

  const subject = '¡Gracias por postular a Austin EBS!';
  const contenido = `
    <p style="margin:0 0 12px">Hola <strong>${esc_(padre) || 'familia'}</strong>,</p>
    <p style="margin:0 0 12px">Soy Laura Unamuno, parte del staff de <strong>Austin Eco Bilingual School</strong> y encargada del proceso de admisiones.</p>
    <p style="margin:0 0 12px">¡Nos alegra muchísimo tu postulación para <strong>${esc_(alumno) || 'su hijo/a'}</strong>! Para conocer el proyecto en detalle y las tarifas, podés ver el brochure y los aranceles acá:</p>
    <p style="margin:0 0 18px"><a href="https://drive.google.com/drive/folders/1c0vFf1MWUcSC8-lqBjBCGDQ-hbXxGQDA" style="color:#3A607A">Brochure y aranceles</a></p>
    <p style="margin:0 0 12px">Para empezar con el proceso, reservá un horario de visita con entrevista y conocé el proyecto educativo en profundidad y las instalaciones del colegio:</p>
    <p style="margin:0 0 20px">${boton_(CALENDAR_LINK, 'Reservar horario de entrevista')}</p>
    <p style="margin:0">Quedo a disposición por cualquier consulta.</p>
  `;
  sendEmail_(to, subject, mailBase_('¡Gracias por postular!', contenido, firma_()));
}

/***************************************************************
 * 2) MAILS AUTOMÁTICOS CUANDO SE EDITA LA COLUMNA P (ESTADO)  *
 ***************************************************************/
function onEdit_SendByStatus(e) {
  // Sin evento no hay nada que hacer: evita que reviente si se ejecuta a mano
  // desde el editor.
  if (!e || !e.range) return;

  // Solo reaccionar si se editó la columna P (16)
  const range = e.range;
  const sh = range.getSheet();
  if (range.getColumn() !== COL.ESTADO_P || range.getRow() === 1) return;

  const newValue = (e.value || '').toString().trim();
  const oldValue = (e.oldValue || '').toString().trim();
  // Si no cambió el valor, no hacer nada
  if (newValue === oldValue) return;

  const row = range.getRow();
  // Se lee de la hoja editada, no de la hoja activa: si había otra pestaña
  // abierta, antes tomaba los datos de la fila equivocada.
  const { values } = getRow_(row, sh);

  const padre = (values[COL.PADRE_NOMBRE - 1] || '').toString().trim();
  const alumno = (values[COL.POSTULANTE_NOMBRE - 1] || '').toString().trim();
  const to = getRecipientEmail_(values);
  if (!to) return;

  const estado = newValue.toLowerCase();
  const P = esc_(padre) || 'familia';
  const A = esc_(alumno) || 'su hijo/a';

  let subject = '';
  let titulo  = '';
  let cuerpo  = '';

  switch (estado) {
    case 'postulado':
      subject = 'Siguiente paso en el proceso de admisión';
      titulo  = 'Siguiente paso';
      cuerpo = `
        <p style="margin:0 0 12px">Hola <strong>${P}</strong>,</p>
        <p style="margin:0 0 12px">Gracias por la postulación de <strong>${A}</strong>.</p>
        <p style="margin:0 0 12px">Estamos muy contentos de acompañarlos en los pasos a seguir para continuar con la reserva de vacante. Podrán encontrar las tarifas acá:</p>
        <p style="margin:0 0 18px"><a href="https://drive.google.com/drive/folders/16zIE1tlrVfoOFLEZumgFkKYSV3US9SNp?usp=sharing" style="color:#3A607A">Ver tarifas</a></p>
        <p style="margin:0">El proceso quedará confirmado una vez que recibamos el comprobante de pago de la reserva de vacante por este medio.</p>
      `;
      break;

    case 'citado entrevista':
      subject = '¡Tu entrevista quedó agendada!';
      titulo  = 'Entrevista agendada';
      cuerpo = `
        <p style="margin:0 0 12px">Hola <strong>${P}</strong>,</p>
        <p style="margin:0 0 12px">Gracias por agendar la entrevista para conocer Austin EBS. Será un gusto recibirlos en la fecha y hora seleccionada.</p>
        <p style="margin:0 0 12px">Si necesitás modificar el horario, podés hacerlo desde acá:</p>
        <p style="margin:0 0 20px">${boton_(CALENDAR_LINK, 'Ver o modificar el horario')}</p>
        <p style="margin:0">¡Nos vemos pronto!</p>
      `;
      break;

    case 'entrevistado':
      subject = '¡Gracias por la entrevista!';
      titulo  = 'Gracias por la entrevista';
      cuerpo = `
        <p style="margin:0 0 12px">Hola <strong>${P}</strong>,</p>
        <p style="margin:0 0 12px">Fue un gusto recibirlos y conocerlos. Estamos orgullosos de que nos contemplen para la elección escolar de <strong>${A}</strong>.</p>
        <p style="margin:0 0 12px">Para seguir acompañándolos en el proceso, les pedimos que completen este breve formulario post entrevista:</p>
        <p style="margin:0 0 20px">${boton_('https://forms.gle/rsQwi9ps1chN2q8x5', 'Completar formulario')}</p>
        <p style="margin:0">En caso de querer avanzar, esperamos su confirmación por este medio.</p>
      `;
      break;

    case 'desiste':
      subject = 'Proceso de admisión: baja solicitada';
      titulo  = 'Proceso de admisión';
      cuerpo = `
        <p style="margin:0 0 12px">Hola <strong>${P}</strong>,</p>
        <p style="margin:0 0 12px">Tomamos nota de que no continuarán con la postulación de ${A}. Gracias por habernos considerado.</p>
        <p style="margin:0">Si desean retomar más adelante, cuenten con nosotros.</p>
      `;
      break;

    case 'lista de espera':
      subject = 'Actualización: lista de espera';
      titulo  = 'Lista de espera';
      cuerpo = `
        <p style="margin:0 0 12px">Hola <strong>${P}</strong>,</p>
        <p style="margin:0 0 12px">Por el momento, la postulación de ${A} se encuentra en <strong>lista de espera</strong>. Les avisaremos ante cualquier novedad.</p>
        <p style="margin:0">¡Muchas gracias! Quedamos a disposición.</p>
      `;
      break;

    case 'matriculado':
      subject = '¡Bienvenidos a la familia Austin EBS!';
      titulo  = '¡Bienvenidos a Austin EBS!';
      cuerpo = `
        <p style="margin:0 0 12px">Hola <strong>${P}</strong>,</p>
        <p style="margin:0 0 12px">Recibimos el comprobante de pago y <strong>${A}</strong> ya se encuentra <strong>matriculado/a</strong>. ¡Bienvenidos a la comunidad Austin!</p>
        <p style="margin:0">Estamos para lo que necesiten.</p>
      `;
      break;

    case 'no queremos':
      subject = 'Gracias por haber considerado Austin EBS';
      titulo  = 'Proceso de admisión';
      cuerpo = `
        <p style="margin:0 0 12px">Hola <strong>${P}</strong>,</p>
        <p style="margin:0 0 12px">Muchas gracias por el interés y por haber considerado a <strong>Austin EBS</strong> para la educación de ${A}.</p>
        <p style="margin:0 0 12px">En esta oportunidad no contamos con vacantes disponibles para continuar con el proceso de admisión.</p>
        <p style="margin:0">Agradecemos sinceramente su tiempo y les deseamos lo mejor en su elección escolar.</p>
      `;
      break;

    case 'en proceso':
      subject = 'Seguimos acompañándolos en el proceso de admisión';
      titulo  = 'Seguimos en contacto';
      cuerpo = `
        <p style="margin:0 0 12px">Hola <strong>${P}</strong>,</p>
        <p style="margin:0 0 12px">Muchas gracias por seguir considerando a <strong>Austin EBS</strong> para la educación de ${A}.</p>
        <p style="margin:0 0 12px">Entendemos que se encuentran evaluando y avanzando en el proceso de postulación. Quedamos a disposición para acompañarlos y responder cualquier consulta.</p>
        <p style="margin:0">Será un gusto seguir en contacto.</p>
      `;
      break;

    default:
      // Si escriben otra cosa en P, no enviamos nada.
      return;
  }

  sendEmail_(to, subject, mailBase_(titulo, cuerpo, firma_()));
}

// ── PUNTO DE ENTRADA HTTP ──────────────────────────────────────
function doGet(e)  {
  // Camino B: clic de una DG en el mail (Aprobar/Rechazar). Devuelve una página
  // HTML de confirmación, no JSON.
  if (e && e.parameter && e.parameter.dg) return handleDGDecision_(e.parameter);
  return handleAPI_(e);
}
function doPost(e) { return handleAPI_(e); }

function handleAPI_(e) {
  const params = (e && e.parameter) || {};

  // Leer datos: primero intenta POST body (JSON o texto plano), luego GET params
  let body = {};
  if (e && e.postData && e.postData.contents) {
    try { body = JSON.parse(e.postData.contents); } catch(_) {
      try { body = JSON.parse(e.postData.contents.trim()); } catch(_2) {}
    }
  }

  const action = body.action || params.action || '';
  const data   = body.data   || (params.data ? JSON.parse(params.data) : params);

  let result = { ok: false, error: 'Acción no reconocida: ' + action };

  try {
    switch (action) {
      case 'ping':          result = { ok: true, msg: 'Austin EBS API activa', version: API_VERSION }; break;
      case 'getTurnos':     result = getTurnos_();   break;
      case 'reservarTurno': result = reservarTurno_(data); break;
      case 'cancelarTurno': result = cancelarTurno_(data); break;
      case 'getBloqueos':   result = getBloqueos_(); break;
      case 'setBloqueo':    result = setBloqueo_(data); break;
      case 'sincronizarBloqueos': result = sincronizarBloqueos_(data); break;
      case 'tomarTurno':    result = tomarTurno_(data); break;
      case 'getDisponibilidad': result = getDisponibilidad_(); break;
      case 'setDisponibilidad': result = setDisponibilidad_(data); break;
      case 'getPlantillas': result = getPlantillas_(); break;
      case 'setPlantillas': result = setPlantillas_(data); break;
      case 'sendMail':      result = sendMailDirect_(data); break;
      case 'sendDGNotif':   result = sendDGNotif_(data); break;
      case 'crearEventoEntrevista': result = crearEventoEntrevista(data); break;
      case 'cancelarEventoEntrevista': result = cancelarEventoEntrevista_(data); break;
    }
  } catch(err) {
    result = { ok: false, error: err.message };
  }

  return ContentService
    .createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

// ── TURNOS ─────────────────────────────────────────────────────
function getTurnos_() {
  const sh = getOrCreate_(SHEET_TURNOS, COLS_TURNOS);
  const rows = sh.getDataRange().getValues();
  const headers = rows[0];
  const turnos = rows.slice(1)
    .map(r => { const o = {}; headers.forEach((h,i) => o[h] = r[i]); return o; })
    .filter(t => t.ID)
    // El panel compara contra "yyyy-MM-dd" y "HH:mm". Se normaliza acá para
    // que también funcionen las filas viejas guardadas como fecha real.
    // Sólo estos tres campos: esta respuesta la puede leer cualquiera sin login, y antes
    // salían también nombre, mail y teléfono de cada familia. Al calendario le alcanza
    // con saber qué horario está tomado.
    .map(t => ({ Fecha: aFecha_(t.Fecha), Hora: aHora_(t.Hora), Estado: t.Estado }));
  return { ok: true, turnos };
}

function reservarTurno_(data) {
  const sh = getOrCreate_(SHEET_TURNOS, COLS_TURNOS);

  const fecha = aFecha_(data.fecha);
  const hora  = aHora_(data.hora);
  if (!fecha || !hora) return { ok: false, error: 'Falta fecha u hora' };

  // Verificar que el slot no esté ya tomado
  const rows = sh.getDataRange().getValues();
  const headers = rows[0];
  const iEstado = headers.indexOf('Estado');
  const iFecha  = headers.indexOf('Fecha');
  const iHora   = headers.indexOf('Hora');
  for (let i = 1; i < rows.length; i++) {
    const estado = String(rows[i][iEstado] || '');
    const tomado = estado === 'reservado' || estado === 'recordatorio_enviado';
    if (aFecha_(rows[i][iFecha]) === fecha && aHora_(rows[i][iHora]) === hora && tomado) {
      return { ok: false, error: 'Este horario ya fue reservado. Por favor elegí otro.' };
    }
  }

  const id = 'T' + Date.now();
  appendFilaTexto_(sh, [
    id, fecha, hora, data.alumnoId || '',
    data.alumno, data.padre, data.email, data.tel || '',
    data.curso, 'reservado', new Date().toISOString()
  ], [2, 3]); // Fecha y Hora como texto

  // Mail de confirmación a la familia
  if (data.email) {
    const fechaLinda = formatFechaAPI_(fecha);
    sendEmail_(data.email,
      'Tu entrevista en Austin EBS está confirmada',
      mailBase_(
        'Entrevista confirmada',
        `<p style="margin:0 0 8px">Hola <strong>${esc_(data.padre)}</strong>,</p>
         <p style="margin:0 0 16px">Tu entrevista en <strong>Austin Eco Bilingual School</strong> está confirmada. Te esperamos con gusto.</p>
         ${datosEntrevista_(fechaLinda, hora)}
         <p style="margin:8px 0">Estudiante: <strong>${esc_(data.alumno)}</strong> &mdash; Curso: <strong>${esc_(data.curso)}</strong></p>
         <p style="margin:16px 0 0;color:#5A5A54;font-size:13px">Vas a recibir un recordatorio 24 horas antes. Si necesitás reprogramar, respondé este mail.</p>`,
        firma_()
      )
    );
  }

  // Notificar a admisiones
  GmailApp.sendEmail(
    SENDER_EMAIL,
    `Nueva entrevista agendada: ${data.alumno} — ${fecha} ${hora}`,
    `Estudiante: ${data.alumno}\nFamilia: ${data.padre}\nEmail: ${data.email}\nTel: ${data.tel||'—'}\nCurso: ${data.curso}\nFecha: ${fecha} ${hora}`,
    { name: 'Sistema Admisiones Austin EBS' }
  );

  // Evento en el calendario de Admisiones. Usa la misma función que el panel,
  // así una entrevista tiene un solo evento sin importar por dónde se cargó.
  crearEventoEntrevista({
    alumno: data.alumno, curso: data.curso, padre: data.padre,
    email: data.email, tel: data.tel, alumnoId: data.alumnoId,
    fecha: fecha, hora: hora
  });

  return { ok: true, turnoId: id };
}

function cancelarTurno_(data) {
  const sh = getOrCreate_(SHEET_TURNOS, COLS_TURNOS);
  const rows = sh.getDataRange().getValues();
  const headers = rows[0];
  const iEstado = headers.indexOf('Estado');
  const iFecha  = headers.indexOf('Fecha');
  const iHora   = headers.indexOf('Hora');
  const iEmail  = headers.indexOf('Email');
  const iPadre  = headers.indexOf('Padre');
  const iAlumno = headers.indexOf('Alumno');

  const fecha = aFecha_(data.fecha);
  const hora  = aHora_(data.hora);

  for (let i = 1; i < rows.length; i++) {
    if (aFecha_(rows[i][iFecha]) === fecha && aHora_(rows[i][iHora]) === hora) {
      const nuevoEstado = data.nuevoEstado || 'cancelado';
      sh.getRange(i + 1, iEstado + 1).setValue(nuevoEstado);

      // El evento no se borra: se renombra, así queda el registro de que estaba
      // agendada y de que no se concretó.
      marcarEventoCancelado_(rows[i][iAlumno], nuevoEstado);

      // Si no asistió → mail de reprogramación. Si el panel mandó el link de auto-reserva
      // (data.linkAgenda), se ofrece a la familia elegir un nuevo día sin volver a completar
      // el formulario; si no vino (versión vieja del panel), el mail sigue funcionando igual.
      if (nuevoEstado === 'reprogramar' && rows[i][iEmail]) {
        const linkAgenda = data.linkAgenda || '';
        const bloqueLink = linkAgenda
          ? `<p style="margin:0 0 16px">Podés elegir vos mismo/a un nuevo día y horario, sin volver a completar todo el formulario, desde este link:</p>
             <p style="margin:0 0 16px;text-align:center"><a href="${linkAgenda}" style="display:inline-block;background:#2F6B3E;color:#fff;text-decoration:none;padding:12px 26px;border-radius:8px;font-weight:600;font-size:14px">Elegir nuevo horario</a></p>
             <p style="margin:0 0 16px;color:#5A5A54;font-size:13px">Si preferís, respondé este mail y lo coordinamos juntos.</p>`
          : `<p style="margin:0 0 16px">Si querés reprogramarla, respondé este mail y coordinamos un nuevo horario con gusto.</p>`;
        sendEmail_(rows[i][iEmail],
          '¡Qué lástima! Podemos reprogramar tu entrevista en Austin EBS',
          mailBase_(
            'Te esperábamos hoy',
            `<p style="margin:0 0 8px">Hola <strong>${esc_(rows[i][iPadre])}</strong>,</p>
             <p style="margin:0 0 16px">Lamentamos que no hayas podido llegar a la entrevista de hoy. Nos hubiera encantado conocerlos.</p>
             ${bloqueLink}
             <p style="margin:0;color:#5A5A54;font-size:13px">Seguimos a tu disposición cuando quieras.</p>`,
            firma_()
          )
        );
      }
      return { ok: true };
    }
  }
  return { ok: false, error: 'Turno no encontrado' };
}

// ── BLOQUEOS ───────────────────────────────────────────────────
function getBloqueos_() {
  const sh = getOrCreate_(SHEET_BLOQUEOS, COLS_BLOQUEOS);
  const rows = sh.getDataRange().getValues();
  const headers = rows[0];
  const bloqueos = rows.slice(1)
    .map(r => { const o = {}; headers.forEach((h,i) => o[h] = r[i]); return o; })
    .filter(b => b.Fecha)
    // Sin el Motivo: es de uso interno y ahí va el nombre del alumno entrevistado.
    .map(b => ({ Fecha: aFecha_(b.Fecha), Hora: aHora_(b.Hora) }));
  return { ok: true, bloqueos };
}

/** Clave de una fila de Bloqueos. Hora vacía y "*" son lo mismo: día completo. */
function claveBloqueo_(fecha, hora) {
  return aFecha_(fecha) + '|' + (aHora_(hora) || '*');
}

/**
 * Agrega o quita UN bloqueo.
 *
 * Al quitar se borra exactamente la fila pedida. Antes, quitar un día completo ("*")
 * borraba todas las filas de esa fecha, incluidas las reservas de entrevistas: esos
 * horarios volvían a ofrecerse estando tomados.
 *
 * Si al quitar viene `motivo`, sólo se borra la fila que tenga ese motivo. Lo usa el
 * formulario público para soltar su propio turno sin poder tocar el de otra familia.
 */
function setBloqueo_(data) {
  const fecha = aFecha_(data.fecha);
  const hora  = data.hora ? aHora_(data.hora) : '*';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, error: 'Falta la fecha' };
  const clave = claveBloqueo_(fecha, hora);

  conCandado_(function () {
    const sh = getOrCreate_(SHEET_BLOQUEOS, COLS_BLOQUEOS);
    const rows = sh.getDataRange().getValues();
    let existe = false;
    for (let i = rows.length - 1; i >= 1; i--) {
      if (claveBloqueo_(rows[i][0], rows[i][1]) !== clave) continue;
      if (!data.eliminar) { existe = true; break; }
      if (data.motivo && String(rows[i][2]) !== String(data.motivo)) continue;
      sh.deleteRow(i + 1);
    }
    if (!data.eliminar && !existe) {
      appendFilaTexto_(sh, [fecha, hora, data.motivo || '', new Date().toISOString()], [1, 2, 3]);
    }
  });

  // Evento en el Google Calendar de Admisiones (idempotente por su propia marca)
  if (data.evento) {
    if (data.eliminar) borrarEventoBloqueo_(fecha, hora);
    else crearEventoBloqueo_(fecha, hora, data.motivo || '');
  }
  return { ok: true };
}

/**
 * Deja la hoja igual que el panel, en un solo pedido.
 *
 * data.quiero: [{fecha, hora, motivo, ts, evento}] todo lo que tiene que estar bloqueado
 * data.quitar: [{fecha, hora, ts}] lo que el panel sabe que se desbloqueó, y cuándo
 *
 * Se agrega lo que falta. Sólo se borra lo que el panel desbloqueó a propósito, y siempre
 * que la fila sea anterior a ese desbloqueo: una familia que tomó el horario DESPUÉS no
 * se toca, aunque el panel todavía no la haya incorporado. Por eso no se reescribe la
 * hoja entera como en Disponibilidad — acá también escriben las familias.
 */
function sincronizarBloqueos_(data) {
  const valida = function (b) { return b && /^\d{4}-\d{2}-\d{2}$/.test(aFecha_(b.fecha)); };
  const quiero = {}, quitar = {};
  ((data && data.quiero) || []).filter(valida).forEach(function (b) { quiero[claveBloqueo_(b.fecha, b.hora)] = b; });
  ((data && data.quitar) || []).filter(valida).forEach(function (b) { quitar[claveBloqueo_(b.fecha, b.hora)] = Number(b.ts) || 0; });

  const altas = [], bajas = [];
  conCandado_(function () {
    const sh = getOrCreate_(SHEET_BLOQUEOS, COLS_BLOQUEOS);
    const rows = sh.getDataRange().getValues();
    const enHoja = {};
    for (let i = rows.length - 1; i >= 1; i--) {
      if (!rows[i][0]) continue;
      const k = claveBloqueo_(rows[i][0], rows[i][1]);
      const creado = new Date(rows[i][3]).getTime() || 0;
      if (!quiero[k] && quitar[k] && creado <= quitar[k]) {
        sh.deleteRow(i + 1);
        bajas.push({ fecha: aFecha_(rows[i][0]), hora: aHora_(rows[i][1]) || '*', motivo: String(rows[i][2] || '') });
      } else {
        enHoja[k] = true;
      }
    }
    Object.keys(quiero).sort().forEach(function (k) { if (!enHoja[k]) altas.push(quiero[k]); });
    if (altas.length) {
      const filas = altas.map(function (b) {
        // La fecha de alta es la del panel, no la de ahora: es la que después se compara
        // contra el momento en que se desbloqueó.
        const creado = new Date(Number(b.ts) || Date.now()).toISOString();
        return [aFecha_(b.fecha), aHora_(b.hora) || '*', b.motivo || '', creado];
      });
      const r = sh.getLastRow() + 1;
      sh.getRange(r, 1, filas.length, 3).setNumberFormat('@');
      sh.getRange(r, 1, filas.length, COLS_BLOQUEOS.length).setValues(filas);
    }
  });

  // Los eventos van con el candado ya suelto: Google Calendar es lento y ninguna familia
  // tiene que esperar por esto para reservar.
  const conEvento = altas.filter(function (b) { return b.evento; });
  let sinEvento = 0;
  if (conEvento.length) {
    const marcas = marcasDeBloqueos_();
    conEvento.forEach(function (b) {
      if (!crearEventoBloqueo_(b.fecha, b.hora, b.motivo || '', marcas)) sinEvento++;
    });
  }
  bajas.forEach(function (b) {
    if (!/^Entrevista:/.test(b.motivo)) borrarEventoBloqueo_(b.fecha, b.hora);
  });
  return { ok: true, agregados: altas.length, quitados: bajas.length, sinEvento: sinEvento };
}

/**
 * Una familia toma un horario desde el formulario público.
 *
 * Revisa y reserva en el mismo paso, con la hoja reservada: si dos familias eligen el
 * mismo turno a la vez, una lo obtiene y a la otra se le avisa. Antes nadie volvía a
 * mirar si el horario seguía libre: bastaba con tener la página abierta desde antes de
 * que Admisiones bloqueara el día.
 *
 * Es repetible: si la misma familia reintenta (se le cortó internet), vuelve a dar ok.
 */
function tomarTurno_(data) {
  const fecha = aFecha_(data.fecha);
  const hora  = aHora_(data.hora);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{2}:\d{2}$/.test(hora)) {
    return { ok: false, error: 'Falta fecha u hora' };
  }
  const motivo  = 'Entrevista: ' + String(data.alumno || '');
  const ocupado = { ok: false, ocupado: true, error: 'Ese horario ya no está disponible' };

  return conCandado_(function () {
    if (fecha < Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd')) return ocupado;

    const sh = getOrCreate_(SHEET_BLOQUEOS, COLS_BLOQUEOS);
    const rows = sh.getDataRange().getValues();
    let propio = false;
    for (let i = 1; i < rows.length; i++) {
      if (aFecha_(rows[i][0]) !== fecha) continue;
      const h = aHora_(rows[i][1]) || '*';
      if (h === '*') return ocupado;
      if (h !== hora) continue;
      if (String(rows[i][2]) !== motivo) return ocupado;
      propio = true;
    }

    const tomado = getTurnos_().turnos.some(function (t) {
      return t.Fecha === fecha && t.Hora === hora &&
             (t.Estado === 'reservado' || t.Estado === 'recordatorio_enviado');
    });
    if (tomado) return ocupado;

    // El horario tiene que seguir en la oferta. Con la hoja vacía mandan los horarios de
    // arranque del sitio, que acá no se conocen: en ese caso no se controla.
    const d = getDisponibilidad_();
    if (Object.keys(d.disponibilidad).length) {
      const f = fecha.split('-');
      const dow = new Date(Number(f[0]), Number(f[1]) - 1, Number(f[2])).getDay() || 7;
      const oferta = (d.disponibilidad[dow] || []).map(function (x) { return x.hora; })
        .concat(d.dispExtra[fecha] || []);
      if (oferta.indexOf(hora) === -1) return ocupado;
    }

    if (!propio) appendFilaTexto_(sh, [fecha, hora, motivo, new Date().toISOString()], [1, 2, 3]);
    return { ok: true };
  });
}

// ── DISPONIBILIDAD ─────────────────────────────────────────────
// Una fila por clave, las horas separadas por coma en una sola celda:
//   Clave "1".."7"      → grilla semanal (1 = lunes ... 7 = domingo)
//   Clave "yyyy-MM-dd"  → turno puntual, abierto sólo esa fecha
//   Clave "anticipacion" / "semanas" / "duracion" → un número suelto, no horarios
//     (horas de anticipación mínima · semanas visibles · minutos que dura la entrevista)
//
// Esta hoja existe porque el formulario de las familias no está logueado y no puede
// leer la config de la nube. Los bloqueos ya viajaban por acá; la disponibilidad no,
// así que la grilla que configuraba el panel no le llegaba a nadie: la familia veía
// siempre los martes/miércoles/jueves que están escritos a mano en el HTML.
function getDisponibilidad_() {
  const sh = getOrCreate_(SHEET_DISP, COLS_DISP);
  const rows = sh.getDataRange().getValues();
  const disponibilidad = {}, dispExtra = {}, params = {};

  for (let i = 1; i < rows.length; i++) {
    // La clave puede volver de Sheets como número (un "3") o como Date (una fecha),
    // por más que se escriba con formato texto: una edición a mano la reconvierte.
    const bruto = rows[i][0];
    const clave = String(bruto == null ? '' : bruto).trim();

    // Los parámetros van en la misma hoja porque la familia los necesita tanto como
    // los horarios: son los que deciden con cuánta anticipación puede reservar y
    // hasta qué semana puede mirar.
    if (PARAMS_DISP.indexOf(clave) >= 0) {
      const n = parseInt(rows[i][1], 10);
      if (n > 0) params[clave] = n;
      continue;
    }

    const horas = String(rows[i][1] == null ? '' : rows[i][1])
      .split(',')
      .map(aHora_)
      .filter(function (h) { return /^\d{2}:\d{2}$/.test(h); });
    if (!horas.length) continue;

    const dow = /^[1-7]$/.test(clave) ? clave : '';
    if (dow) {
      disponibilidad[dow] = horas.map(function (h) { return { hora: h }; });
    } else {
      const fecha = aFecha_(bruto);
      if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) dispExtra[fecha] = horas;
    }
  }
  return { ok: true, disponibilidad: disponibilidad, dispExtra: dispExtra, params: params };
}

function setDisponibilidad_(data) {
  const sh = getOrCreate_(SHEET_DISP, COLS_DISP);
  const ahora = new Date().toISOString();
  const filas = [];

  const limpiar = function (lista) {
    return (lista || [])
      .map(function (s) { return aHora_(s && s.hora !== undefined ? s.hora : s); })
      .filter(function (h) { return /^\d{2}:\d{2}$/.test(h); });
  };

  const semanal = (data && data.disponibilidad) || {};
  [1, 2, 3, 4, 5, 6, 7].forEach(function (dow) {
    const horas = limpiar(semanal[dow] || semanal[String(dow)]);
    if (horas.length) filas.push([String(dow), horas.join(', '), ahora]);
  });

  const extra = (data && data.dispExtra) || {};
  Object.keys(extra).sort().forEach(function (clave) {
    const fecha = aFecha_(clave);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return;
    const horas = limpiar(extra[clave]);
    if (horas.length) filas.push([fecha, horas.join(', '), ahora]);
  });

  const params = (data && data.params) || {};
  PARAMS_DISP.forEach(function (p) {
    const n = parseInt(params[p], 10);
    if (n > 0) filas.push([p, String(n), ahora]);
  });

  // Se reescribe la hoja entera: el panel manda siempre el estado completo, así no
  // hay que reconciliar qué se borró. El último que guarda gana, igual que el merge
  // de config en la nube.
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, COLS_DISP.length).clearContent();
  }
  if (filas.length) {
    // Clave y Horas como texto, o Sheets convierte "3" en número y "08:30" en hora.
    sh.getRange(2, 1, filas.length, 2).setNumberFormat('@');
    sh.getRange(2, 1, filas.length, COLS_DISP.length).setValues(filas);
  }
  return { ok: true, filas: filas.length };
}

/*****************************************************
 * PLANTILLAS DE MAIL — canal de publicación al público *
 *****************************************************/
// El navegador de una familia no está logueado: nunca lee la nube, así que se queda con
// los textos por defecto escritos en el código del sitio. Pasó de verdad: el staff editó
// la plantilla de "entrevista confirmada" en el panel y una familia que reagendó recibió
// igual la versión vieja.
// Esta hoja es el único camino por el que un texto editado en el panel llega a una
// familia. Es un canal de publicación, no una fuente de datos: el panel la reescribe
// entera cada vez que se guarda una plantilla. Editarla a mano acá no sirve — se pierde
// en el próximo guardado. Las plantillas se editan en el panel, solapa Plantillas.

// Dos links que los mails interpolan ({{link_drive}}, {{link_calendario}}) y que también
// viven en la config del panel, así que viajan por el mismo camino. El link va en la
// columna Asunto.
const TPL_CFG = { '__drive': 'drive', '__calendario': 'calendar' };

function getPlantillas_() {
  const sh = getOrCreate_(SHEET_TPL, COLS_TPL);
  const rows = sh.getDataRange().getValues();
  const emails = {}, config = {};

  for (let i = 1; i < rows.length; i++) {
    const clave = String(rows[i][0] == null ? '' : rows[i][0]).trim();
    if (!clave) continue;
    if (TPL_CFG[clave]) {
      const link = String(rows[i][1] == null ? '' : rows[i][1]).trim();
      if (link) config[TPL_CFG[clave]] = link;
      continue;
    }
    const subj = String(rows[i][1] == null ? '' : rows[i][1]);
    const body = String(rows[i][2] == null ? '' : rows[i][2]);
    // Una fila a medias no se publica: mejor que la familia reciba el texto por defecto
    // del sitio que un mail sin asunto o sin cuerpo.
    if (!subj || !body) continue;
    emails[clave] = { subj: subj, body: body };
  }
  return { ok: true, emails: emails, config: config };
}

function setPlantillas_(data) {
  const sh = getOrCreate_(SHEET_TPL, COLS_TPL);
  const ahora = new Date().toISOString();
  const filas = [];

  const emails = (data && data.emails) || {};
  Object.keys(emails).sort().forEach(function (clave) {
    const t = emails[clave] || {};
    const subj = String(t.subj == null ? '' : t.subj);
    const body = String(t.body == null ? '' : t.body);
    if (!clave || !subj || !body) return;
    filas.push([String(clave), subj, body, ahora]);
  });

  const cfg = (data && data.config) || {};
  Object.keys(TPL_CFG).forEach(function (clave) {
    const link = String(cfg[TPL_CFG[clave]] == null ? '' : cfg[TPL_CFG[clave]]).trim();
    if (link) filas.push([clave, link, '', ahora]);
  });

  // Se reescribe la hoja entera, igual que Disponibilidad: el panel manda siempre el
  // estado completo y así una plantilla borrada allá desaparece también de acá.
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, COLS_TPL.length).clearContent();
  }
  if (filas.length) {
    // Texto, o Sheets interpreta como fórmula cualquier cuerpo que arranque con "=".
    sh.getRange(2, 1, filas.length, 3).setNumberFormat('@');
    sh.getRange(2, 1, filas.length, COLS_TPL.length).setValues(filas);
  }
  return { ok: true, filas: filas.length };
}

// Marca invisible que identifica un bloqueo dentro de su evento de calendario, para
// poder moverlo/borrarlo sin duplicar. Día completo usa 'dia'.
function marcaBloqueo_(fecha, hora) {
  const h = (!hora || hora === '*' || hora === '') ? 'dia' : String(hora);
  return 'AEBS-BLOQ[' + aFecha_(fecha) + '|' + h + ']';
}

// Marcas de todos los bloqueos que ya tienen evento, en una sola consulta. Al bloquear un
// mes entero, buscar día por día era una consulta al calendario por cada uno.
function marcasDeBloqueos_() {
  const marcas = {};
  try {
    const cal = calAdmisiones_();
    const hoy = new Date();
    const desde = new Date(hoy.getTime() - 120 * 24 * 3600 * 1000);
    const hasta = new Date(hoy.getTime() + 500 * 24 * 3600 * 1000);
    cal.getEvents(desde, hasta, { search: 'AEBS' }).forEach(function (ev) {
      const m = String(ev.getDescription() || '').match(/AEBS-BLOQ\[[^\]]*\]/);
      if (m) marcas[m[0]] = true;
    });
  } catch (_) { return null; }
  return marcas;
}

// Crea el evento de bloqueo en el calendario de Admisiones. Idempotente: si ya existe
// (misma fecha y alcance horario), no lo duplica. `marcas` es opcional: la lista de los
// que ya existen, para no volver a consultarla. Devuelve si el evento quedó creado.
function crearEventoBloqueo_(fecha, hora, motivo, marcas) {
  try {
    const cal = calAdmisiones_();
    if (!cal) return false;
    const marca = marcaBloqueo_(fecha, hora);
    if (marcas ? marcas[marca] : buscarEventoAlumno_(cal, marca)) return true;
    const f = aFecha_(fecha).split('-');
    const esDia = (!hora || hora === '*' || hora === '');
    const titulo = '🚫 BLOQUEADO' + (motivo ? ' — ' + motivo : '');
    const detalle = [
      motivo ? 'Motivo: ' + motivo : 'Turno bloqueado para entrevistas.',
      '',
      'Evento del Sistema de Admisiones. No borrar la linea de abajo:',
      marca
    ].filter(function (x) { return x !== ''; }).join('\n');
    if (esDia) {
      const d = new Date(Number(f[0]), Number(f[1]) - 1, Number(f[2]));
      cal.createAllDayEvent(titulo, d, { description: detalle });
    } else {
      const hm = aHora_(hora).split(':');
      const inicio = new Date(Number(f[0]), Number(f[1]) - 1, Number(f[2]), Number(hm[0]), Number(hm[1]), 0);
      const fin = new Date(inicio.getTime() + duracionEntrevista_() * 60000);
      cal.createEvent(titulo, inicio, fin, { description: detalle });
    }
    return true;
  } catch (_) { return false; }
}

// Borra el evento de bloqueo del calendario de Admisiones.
function borrarEventoBloqueo_(fecha, hora) {
  try {
    const cal = calAdmisiones_();
    if (!cal) return;
    const ev = buscarEventoAlumno_(cal, marcaBloqueo_(fecha, hora));
    if (ev) ev.deleteEvent();
  } catch (_) {}
}

// ── CALENDARIO DE ADMISIONES ───────────────────────────────────

// Guarda el motivo real por el que no se pudo abrir el calendario. Sin esto, el
// error quedaba tapado por el try/catch y no se podia distinguir "falta el
// permiso de Calendar" de "el calendario no esta compartido".
let _calError = '';

/** Abre el calendario de Admisiones. Si no lo encuentra, usa el del script. */
function calAdmisiones_() {
  _calError = '';
  let cal = null;
  try { cal = CalendarApp.getCalendarById(CAL_ADMISIONES); }
  catch (e) { _calError = String(e); }
  if (!cal) {
    try { cal = CalendarApp.getDefaultCalendar(); }
    catch (e) { if (!_calError) _calError = String(e); }
  }
  if (!cal && !_calError) {
    _calError = 'El calendario ' + CAL_ADMISIONES +
                ' no existe o no esta compartido con la cuenta que ejecuta el script.';
  }
  return cal;
}

/**
 * Marca invisible que identifica al alumno dentro del evento.
 * Sirve para que, si se cambia la fecha de la entrevista, se mueva el evento
 * que ya existe en vez de crear uno nuevo al lado.
 */
function marcaAlumno_(nombre) {
  const s = String(nombre || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s ? 'AEBS[' + s + ']' : '';
}

/** Busca el evento de ese alumno en una ventana amplia alrededor de hoy. */
function buscarEventoAlumno_(cal, marca) {
  if (!cal || !marca) return null;
  const hoy = new Date();
  const desde = new Date(hoy.getTime() - 120 * 24 * 3600 * 1000);
  const hasta = new Date(hoy.getTime() + 500 * 24 * 3600 * 1000);
  let evs = [];
  try { evs = cal.getEvents(desde, hasta, { search: 'AEBS' }); } catch (_) { return null; }
  for (let i = 0; i < evs.length; i++) {
    try {
      if (String(evs[i].getDescription() || '').indexOf(marca) !== -1) return evs[i];
    } catch (_) {}
  }
  return null;
}

/**
 * Crea (o mueve, si ya existía) el evento de la entrevista en el calendario de
 * Admisiones. La llama el panel al agendar a mano y también reservarTurno_.
 *
 * Sin guion bajo al final a propósito: así aparece en el desplegable "Ejecutar"
 * del editor, que es como se autoriza el permiso de Calendar la primera vez.
 */
function crearEventoEntrevista(d) {
  try {
    if (!d || !d.fecha || !d.hora) return { ok: false, error: 'Falta fecha u hora' };

    const cal = calAdmisiones_();
    if (!cal) return { ok: false, error: 'No se pudo abrir el calendario de Admisiones: ' + _calError };

    const fecha = aFecha_(d.fecha);
    const hora  = aHora_(d.hora);
    const f  = fecha.split('-');
    const hm = hora.split(':');
    const inicio = new Date(Number(f[0]), Number(f[1]) - 1, Number(f[2]), Number(hm[0]), Number(hm[1]), 0);
    if (isNaN(inicio.getTime())) return { ok: false, error: 'Fecha u hora inválida: ' + fecha + ' ' + hora };
    const fin = new Date(inicio.getTime() + duracionEntrevista_() * 60000);

    const marca  = marcaAlumno_(d.alumno);
    const titulo = 'ENTREVISTA: ' + (d.alumno || 'Sin nombre') + (d.curso ? ' (' + d.curso + ')' : '');
    const lugar  = d.lugar || LUGAR_ENTREVISTA;

    const detalle = [
      'Familia: '  + (d.padre || '—'),
      'Email: '    + (d.email || '—'),
      'Telefono: ' + (d.tel   || '—'),
      d.curso ? 'Curso: ' + d.curso : '',
      d.nivel ? 'Nivel: ' + d.nivel : '',
      d.anio  ? 'Ciclo lectivo: ' + d.anio : '',
      d.alumnoId ? 'Ficha N° ' + d.alumnoId : '',
      '',
      'Evento del Sistema de Admisiones. No borrar la linea de abajo:',
      marca
    ].filter(function (x) { return x !== ''; }).join('\n');

    // Si el alumno ya tenía evento, se mueve en vez de duplicarlo.
    const previo = buscarEventoAlumno_(cal, marca);
    if (previo) {
      previo.setTitle(titulo);
      previo.setTime(inicio, fin);
      previo.setDescription(detalle);
      previo.setLocation(lugar);
      return { ok: true, eventId: previo.getId(), actualizado: true };
    }

    const ev = cal.createEvent(titulo, inicio, fin, { description: detalle, location: lugar });
    try { ev.addPopupReminder(60); } catch (_) {}
    return { ok: true, eventId: ev.getId(), actualizado: false };

  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

/**
 * Da de baja la entrevista en el calendario de Admisiones. La llama el panel al marcar
 * "no asistió" y cuando la familia reprograma desde el link de auto-reserva.
 *
 * NO MANDA NINGÚN MAIL, y esto es lo importante: el mail a la familia lo manda el panel
 * con la plantilla que edita el equipo. Antes el panel usaba `cancelarTurno`, que manda
 * su propio mail desde acá, y la familia terminaba recibiendo dos.
 *
 * Busca el evento por FECHA + HORA del turno viejo, no por la marca del alumno. Es a
 * propósito: en la reagenda el panel pide borrar el viejo y crear el nuevo casi al mismo
 * tiempo, y si se buscara por alumno esta función podía llegar tarde y borrar el evento
 * nuevo. Matcheando el horario viejo eso no puede pasar.
 *
 * data: { fecha:'yyyy-MM-dd', hora:'HH:mm', motivo:'reprogramar'|'reprogramado', alumno? }
 *  - motivo 'reprogramado' (la familia ya eligió otro día): se borra, porque el panel crea
 *    el evento nuevo inmediatamente después.
 *  - cualquier otro motivo (incluido 'reprogramar' = no asistió): se renombra con prefijo,
 *    igual que hacía cancelarTurno_, así queda el registro de que la entrevista existió.
 */
function cancelarEventoEntrevista_(data) {
  try {
    if (!data || !data.fecha) return { ok: false, error: 'Falta fecha' };

    const cal = calAdmisiones_();
    if (!cal) return { ok: false, error: 'No se pudo abrir el calendario de Admisiones: ' + _calError };

    const fecha  = aFecha_(data.fecha);
    const hora   = data.hora ? aHora_(data.hora) : '';
    const motivo = String(data.motivo || 'reprogramar');
    const f = fecha.split('-');
    const desde = new Date(Number(f[0]), Number(f[1]) - 1, Number(f[2]), 0, 0, 0);
    const hasta = new Date(Number(f[0]), Number(f[1]) - 1, Number(f[2]), 23, 59, 59);

    // Candidatos: eventos de entrevista de ese día, en ese horario.
    let candidatos = cal.getEvents(desde, hasta).filter(function (ev) {
      const titulo = String(ev.getTitle() || '').toUpperCase();
      if (titulo.indexOf('ENTREVISTA') === -1) return false; // no tocar nada más de la agenda
      if (!hora) return true;
      return Utilities.formatDate(ev.getStartTime(), tz_(), 'HH:mm') === hora;
    });

    // Si vino el nombre del alumno y alguno de esos eventos lleva su marca, es ése y no otro
    // (dos entrevistas en el mismo horario, por ejemplo).
    const marca = data.alumno ? marcaAlumno_(data.alumno) : '';
    if (marca) {
      const conMarca = candidatos.filter(function (ev) {
        return String(ev.getDescription() || '').indexOf(marca) !== -1;
      });
      if (conMarca.length) candidatos = conMarca;
    }

    if (!candidatos.length) return { ok: true, encontrados: 0 };

    const prefijo = motivo === 'reprogramar' ? 'NO ASISTIÓ — ' : 'CANCELADA — ';
    let borrados = 0, renombrados = 0;
    candidatos.forEach(function (ev) {
      if (motivo === 'reprogramado') { ev.deleteEvent(); borrados++; return; }
      const t = ev.getTitle();
      if (t.indexOf(prefijo) !== 0) ev.setTitle(prefijo + t);
      renombrados++;
    });

    return { ok: true, encontrados: candidatos.length, borrados: borrados, renombrados: renombrados };

  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

/** Renombra el evento cuando la entrevista se cancela o hay que reprogramarla. */
function marcarEventoCancelado_(alumno, estado) {
  try {
    const cal = calAdmisiones_();
    const ev = buscarEventoAlumno_(cal, marcaAlumno_(alumno));
    if (!ev) return;
    const prefijo = estado === 'reprogramar' ? 'NO ASISTIÓ — ' : 'CANCELADA — ';
    const t = ev.getTitle();
    if (t.indexOf(prefijo) !== 0) ev.setTitle(prefijo + t);
  } catch (_) {}
}

// ── MAIL DIRECTO DESDE EL PANEL DE ADMISIONES ──────────────────
function sendMailDirect_(data) {
  if (!data.to || !data.subject || !data.body) {
    return { ok: false, error: 'Faltan campos: to, subject, body' };
  }

  // El panel arma el mail ya diseñado y lo manda en 'html'. Si viene, se usa tal
  // cual y se aprovecha 'body' como alternativa en texto plano.
  if (data.html) {
    sendEmail_(data.to, data.subject, data.html, data.body);
    return { ok: true };
  }

  // Si no viene diseñado (por compatibilidad), se arma acá a partir del texto.
  const htmlBody = mailBase_(
    data.subject,
    data.body
      .replace(/\n\n/g, '</p><p style="margin:0 0 12px">')
      .replace(/\n/g, '<br>')
      .replace(/^/, '<p style="margin:0 0 12px">')
      .replace(/$/, '</p>'),
    firma_()
  );
  sendEmail_(data.to, data.subject, htmlBody, data.body);
  return { ok: true };
}

// ── CAMINO B: DECISIÓN DG POR MAIL ─────────────────────────────

/** Secreto para firmar los links. Sin esto el camino B no funciona. */
function dgSecret_() {
  return PropertiesService.getScriptProperties().getProperty('DG_SECRET') || '';
}

/** Firma un id+acción con HMAC-SHA256. Los links no se pueden falsificar sin el secreto. */
function dgToken_(id, accion) {
  const secret = dgSecret_();
  if (!secret) return '';
  const raw = Utilities.computeHmacSha256Signature(String(id) + '|' + String(accion), secret);
  return Utilities.base64EncodeWebSafe(raw).replace(/=+$/, '');
}

/** URL /exec de esta implementación (para los botones del mail). */
function dgWebAppUrl_() {
  return ScriptApp.getService().getUrl();
}

/**
 * Manda el mail a las DGs con el cuerpo editable + dos botones firmados.
 * data: { to, subject, body, id, alumno, curso, anio, padre, email }
 */
function sendDGNotif_(data) {
  if (!data.to || !data.subject || !data.id) {
    return { ok: false, error: 'Faltan campos: to, subject, id' };
  }
  if (!dgSecret_()) return { ok: false, error: 'Falta DG_SECRET en Propiedades del script' };

  const base   = dgWebAppUrl_();
  const tOk     = dgToken_(data.id, 'aprobar');
  const tNo     = dgToken_(data.id, 'rechazar');
  const linkOk = base + '?dg=1&accion=aprobar&id='  + encodeURIComponent(data.id) + '&t=' + encodeURIComponent(tOk);
  const linkNo = base + '?dg=1&accion=rechazar&id=' + encodeURIComponent(data.id) + '&t=' + encodeURIComponent(tNo);

  // Cuerpo editable (viene del panel) → párrafos HTML.
  const intro = String(data.body || '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/\n\n/g, '</p><p style="margin:0 0 12px">')
    .replace(/\n/g, '<br>')
    .replace(/^/, '<p style="margin:0 0 12px">')
    .replace(/$/, '</p>');

  const botones = `
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:24px 0 8px">
    <tr>
      <td align="center" style="padding:0 6px">
        <a href="${linkOk}" style="display:inline-block;background:#2E7D32;color:#fff;text-decoration:none;font:700 15px Arial,Helvetica,sans-serif;padding:14px 30px;border-radius:8px">✓ Aprobar postulación</a>
      </td>
      <td align="center" style="padding:0 6px">
        <a href="${linkNo}" style="display:inline-block;background:#C62828;color:#fff;text-decoration:none;font:700 15px Arial,Helvetica,sans-serif;padding:14px 30px;border-radius:8px">✕ Rechazar</a>
      </td>
    </tr>
  </table>
  <p style="margin:6px 0 0;font-size:12px;color:#95958E;text-align:center">Con que una de las dos Direcciones responda alcanza. La primera respuesta queda registrada.</p>`;

  const html = mailBase_(data.subject, intro + botones, firma_());
  sendEmail_(data.to, data.subject, html, data.body);
  return { ok: true };
}

/**
 * Recibe el clic de la DG (GET ?dg=1&accion=&id=&t=), valida el token, registra
 * la decisión en Firestore (dg-decisiones/{id}) y devuelve una página HTML.
 * La primera decisión gana: el create con documentId falla si ya existe.
 */
function handleDGDecision_(params) {
  const id     = params.id || '';
  const accion = (params.accion || '').toLowerCase();
  const token  = params.t || '';

  if (!id || (accion !== 'aprobar' && accion !== 'rechazar')) {
    return paginaDG_('Link inválido', 'El enlace no es válido. Revisá que hayas copiado la dirección completa.', '#C62828');
  }
  if (!dgSecret_()) {
    return paginaDG_('No disponible', 'Falta configurar el sistema (DG_SECRET). Avisá al equipo de admisiones.', '#C62828');
  }
  if (token !== dgToken_(id, accion)) {
    return paginaDG_('Link inválido', 'La firma del enlace no coincide. Por seguridad no se registró nada.', '#C62828');
  }

  const alumno = params.alumno || '';
  const res = fsCrearDecisionDG_(id, accion, alumno);

  if (res.yaExistia) {
    return paginaDG_('Ya estaba resuelto', 'Esta postulación ya la resolvió la otra Dirección. No se registró un cambio nuevo.', '#B45309');
  }
  if (!res.ok) {
    return paginaDG_('No se pudo registrar', 'Ocurrió un error guardando la decisión. Probá de nuevo en unos minutos.', '#C62828');
  }

  if (accion === 'aprobar') {
    return paginaDG_('✓ Postulación aprobada', 'Registramos tu aprobación. El equipo de admisiones la va a ver reflejada en el sistema en los próximos minutos.', '#2E7D32');
  }
  return paginaDG_('Postulación rechazada', 'Registramos el rechazo. El equipo de admisiones va a avisar a la familia.', '#C62828');
}

/**
 * Crea dg-decisiones/{id} en Firestore con documentId fijo. Si ya existe (otra DG
 * respondió antes), Firestore devuelve 409 y devolvemos yaExistia.
 */
function fsCrearDecisionDG_(id, accion, alumno) {
  const url = DG_FS_BASE + '/' + DG_FS_COL + '?documentId=' + encodeURIComponent(String(id));
  const payload = { fields: {
    accion:    { stringValue: accion },
    alumno:    { stringValue: String(alumno || '') },
    timestamp: { integerValue: String(Date.now()) }
  }};
  const resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  const code = resp.getResponseCode();
  if (code >= 200 && code < 300) return { ok: true, yaExistia: false };
  // 409 = el documento ya existe → otra DG decidió primero (primera decisión gana).
  // No leemos la decisión previa: la regla de dg-decisiones no permite lectura sin auth.
  if (code === 409) return { ok: false, yaExistia: true };
  return { ok: false, yaExistia: false, error: 'HTTP ' + code + ': ' + resp.getContentText() };
}

/** Página HTML de confirmación que ve la DG tras el clic. */
function paginaDG_(titulo, texto, color) {
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title></head>
<body style="margin:0;background:#EEE9DF;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:48px 16px"><tr><td align="center">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="width:100%;max-width:480px;background:#fff;border-radius:12px;border:1px solid #E3DED3;overflow:hidden">
  <tr><td style="height:6px;background:${color}"></td></tr>
  <tr><td style="padding:36px 32px;text-align:center">
    <img src="${MAIL_LOGO}" width="180" alt="Austin EBS" style="display:block;margin:0 auto 24px;max-width:60%;height:auto">
    <div style="font:700 22px Georgia,serif;color:${color};margin:0 0 14px">${titulo}</div>
    <div style="font-size:15px;line-height:1.7;color:#252520">${texto}</div>
    <div style="margin-top:26px;font-size:12px;color:#95958E">Podés cerrar esta pestaña.</div>
  </td></tr>
</table>
</td></tr></table></body></html>`;
  return HtmlService.createHtmlOutput(html)
    .addMetaTag('viewport', 'width=device-width,initial-scale=1');
}

// ── TRIGGERS AUTOMÁTICOS ───────────────────────────────────────

/**
 * Recordatorio 24hs antes — APAGADO (RECORDATORIO_AUTOMATICO = false).
 * El recordatorio lo manda el panel de admisiones con la plantilla que edita el
 * equipo ("Recordatorio de entrevista"), para todas las entrevistas agendadas y
 * sin repetir. Esta función queda como referencia; no borrar el trigger hace
 * falta, con la bandera en false no envía nada.
 */
function enviarRecordatorios_() {
  if (!RECORDATORIO_AUTOMATICO) return;
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TURNOS);
  if (!sh) return;
  const manana = new Date();
  manana.setDate(manana.getDate() + 1);
  const fechaManana = Utilities.formatDate(manana, tz_(), 'yyyy-MM-dd');

  const rows = sh.getDataRange().getValues();
  const headers = rows[0];
  const idx = h => headers.indexOf(h);

  for (let i = 1; i < rows.length; i++) {
    const fecha  = aFecha_(rows[i][idx('Fecha')]);
    const estado = String(rows[i][idx('Estado')]);
    if (fecha === fechaManana && estado === 'reservado') {
      const email  = String(rows[i][idx('Email')]);
      const padre  = String(rows[i][idx('Padre')]);
      const hora   = aHora_(rows[i][idx('Hora')]);
      if (email) {
        sendEmail_(email,
          'Recordatorio: tu entrevista en Austin EBS es mañana',
          mailBase_(
            'Tu entrevista es mañana',
            `<p style="margin:0 0 8px">Hola <strong>${esc_(padre)}</strong>,</p>
             <p style="margin:0 0 16px">Te recordamos que mañana tenés tu entrevista en Austin EBS. ¡Te esperamos!</p>
             ${datosEntrevista_(formatFechaAPI_(fecha), hora)}
             <p style="margin:16px 0 0;color:#5A5A54;font-size:13px">Si necesitás reprogramar, respondé este mail antes de esta noche.</p>`,
            firma_()
          )
        );
        sh.getRange(i + 1, idx('Estado') + 1).setValue('recordatorio_enviado');
      }
    }
  }
}

/**
 * Mail post-entrevista automático.
 * Corre cada 30 min. Detecta entrevistas que ya pasaron.
 *
 * Apagado por defecto (POST_ENTREVISTA_AUTOMATICO): el panel manda este mismo
 * mail al mover la ficha a "Entrevistado", y con los dos prendidos la familia
 * lo recibiría dos veces. Igual marca el turno como pasado.
 */
function verificarPostEntrevista_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TURNOS);
  if (!sh) return;
  const ahora   = new Date();
  const hoyStr  = Utilities.formatDate(ahora, tz_(), 'yyyy-MM-dd');
  const horaMin = ahora.getHours() * 60 + ahora.getMinutes();

  const rows = sh.getDataRange().getValues();
  const headers = rows[0];
  const idx = h => headers.indexOf(h);

  for (let i = 1; i < rows.length; i++) {
    const fecha  = aFecha_(rows[i][idx('Fecha')]);
    const hora   = aHora_(rows[i][idx('Hora')]);
    const estado = String(rows[i][idx('Estado')]);
    if (estado !== 'reservado' && estado !== 'recordatorio_enviado') continue;

    const partes = hora.split(':');
    const hh = Number(partes[0]), mm = Number(partes[1]);
    if (isNaN(hh) || isNaN(mm)) continue;
    const yaPaso = fecha < hoyStr ||
      (fecha === hoyStr && horaMin >= (hh * 60 + mm + 60)); // 1h después

    if (yaPaso) {
      const email  = String(rows[i][idx('Email')]);
      const padre  = String(rows[i][idx('Padre')]);
      const alumno = String(rows[i][idx('Alumno')]);
      if (POST_ENTREVISTA_AUTOMATICO && email) {
        sendEmail_(email,
          'Gracias por la entrevista — Austin EBS',
          mailBase_(
            'Gracias por la entrevista',
            `<p style="margin:0 0 8px">Hola <strong>${esc_(padre)}</strong>,</p>
             <p style="margin:0 0 16px">Fue un gusto recibirlos y conocerlos. Estamos orgullosos de que nos contemplen para la elección escolar de <strong>${esc_(alumno)}</strong>.</p>
             <p style="margin:0 0 12px">Para continuar con el proceso, les pedimos que completen este breve formulario:</p>
             <p style="margin:0 0 20px">${boton_('https://forms.gle/rsQwi9ps1chN2q8x5', 'Completar formulario post-entrevista')}</p>
             <p style="margin:0;color:#5A5A54;font-size:13px">En caso de querer avanzar, esperamos su confirmación por este medio.</p>`,
            firma_()
          )
        );
      }
      // El turno se marca como pasado igual, así el horario deja de figurar
      // ocupado en el calendario de las familias.
      sh.getRange(i + 1, idx('Estado') + 1).setValue('post_entrevista_enviado');
    }
  }
}

/**
 * Instalar los triggers automáticos.
 * EJECUTAR UNA SOLA VEZ manualmente.
 */
function instalarTriggers_API() {
  // Solo agregar los nuevos — no toca los triggers del Form que ya existen
  const triggers = ScriptApp.getProjectTriggers();
  const nombres = triggers.map(t => t.getHandlerFunction());

  if (!nombres.includes('enviarRecordatorios_')) {
    ScriptApp.newTrigger('enviarRecordatorios_')
      .timeBased().everyDays(1).atHour(8).create();
  }
  if (!nombres.includes('verificarPostEntrevista_')) {
    ScriptApp.newTrigger('verificarPostEntrevista_')
      .timeBased().everyMinutes(30).create();
  }
  Logger.log('Triggers API instalados. Triggers existentes preservados.');
}

/**
 * Chequeo rápido para ejecutar desde el editor (menú Ejecutar).
 * Verifica el acceso al calendario y que las fechas se lean bien.
 * No manda mails ni crea eventos.
 */
/**
 * Ejecutar UNA sola vez desde el editor para autorizar el permiso "Conectarse a
 * un servicio externo" (UrlFetchApp), que el camino B necesita para escribir la
 * decisión de la DG en Firestore. Hace solo una lectura de prueba (no escribe nada).
 */
function autorizarCaminoB() {
  const url = DG_FS_BASE + '/' + DG_FS_COL + '/__probe__';
  const r = UrlFetchApp.fetch(url, { method: 'get', muteHttpExceptions: true });
  Logger.log('Autorización OK — Firestore respondió HTTP ' + r.getResponseCode());
  return 'Autorización OK (HTTP ' + r.getResponseCode() + ')';
}

function probarSistema() {
  const out = [];
  out.push('Zona horaria de la planilla: ' + tz_());

  const cal = calAdmisiones_();
  out.push('Calendario: ' + (cal ? cal.getName() + ' (' + cal.getId() + ')'
                                 : 'NO ACCESIBLE -> ' + _calError));
  out.push('Ejecuta como: ' + (function(){ try { return Session.getEffectiveUser().getEmail(); } catch (e) { return '?'; } })());

  const t = getTurnos_();
  out.push('Turnos leidos: ' + (t.turnos ? t.turnos.length : 0));
  (t.turnos || []).slice(-3).forEach(function (x) {
    out.push('  ' + x.Fecha + ' ' + x.Hora + '  [' + x.Estado + ']');
  });

  const b = getBloqueos_();
  out.push('Bloqueos leidos: ' + (b.bloqueos ? b.bloqueos.length : 0));
  (b.bloqueos || []).slice(-3).forEach(function (x) {
    out.push('  ' + x.Fecha + ' ' + x.Hora);
  });

  out.push('Las fechas tienen que verse como 2026-08-30 y las horas como 14:30.');
  Logger.log(out.join('\n'));
  return out.join('\n');
}

// ── HELPERS ────────────────────────────────────────────────────
function getOrCreate_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#2C4A5E')
      .setFontColor('#ffffff');
    // Fecha y Hora como texto desde el arranque.
    const cFecha = headers.indexOf('Fecha') + 1;
    const cHora  = headers.indexOf('Hora') + 1;
    if (cFecha) sh.getRange(2, cFecha, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    if (cHora)  sh.getRange(2, cHora,  sh.getMaxRows() - 1, 1).setNumberFormat('@');
  }
  return sh;
}

/** Pie de firma común a todos los mails. */
function firma_() {
  return 'Laura Unamuno &mdash; Admisiones Austin EBS &mdash; ' +
         '<a href="mailto:admisiones@austinebs-ah.edu.ar" style="color:#3A607A">admisiones@austinebs-ah.edu.ar</a>';
}

/** Botón de acción. */
function boton_(url, texto) {
  return '<a href="' + url + '" style="background:#E8621A;color:#ffffff;padding:12px 24px;' +
         'border-radius:8px;text-decoration:none;font-weight:bold;font-size:14px;display:inline-block">' +
         texto + '</a>';
}

// ── TEMPLATE BASE DE MAIL ──────────────────────────────────────
function mailBase_(titulo, contenido, footer) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#EEE9DF;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEE9DF;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #E3DED3">
  <!-- Encabezado -->
  <tr><td align="center" style="background:#F8F6F0;padding:26px 32px 20px;border-bottom:3px solid #E8621A">
    <img src="${MAIL_LOGO}" width="210" alt="Austin Eco Bilingual School" style="display:block;border:0;width:210px;max-width:74%;height:auto;margin:0 auto 10px">
    <div style="font:400 11.5px Arial,Helvetica,sans-serif;color:#95958E;letter-spacing:.09em;text-transform:uppercase">Admisiones</div>
  </td></tr>
  <!-- Título -->
  <tr><td style="padding:22px 32px 0">
    <div style="font:700 19px Georgia,serif;color:#2C4A5E">${titulo}</div>
  </td></tr>
  <!-- Contenido -->
  <tr><td style="padding:16px 32px 26px;color:#252520;font-size:15px;line-height:1.7;word-break:break-word">${contenido}</td></tr>
  <!-- Pie -->
  <tr><td style="background:#F8F6F0;padding:18px 32px;border-top:1px solid #E3DED3">
    <p style="margin:0;font-size:12px;line-height:1.7;color:#95958E">${footer || firma_()}</p>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

function datosEntrevista_(fecha, hora) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#EEE9DF;border-radius:8px;margin:20px 0">
    <tr><td style="padding:18px 20px">
      <table role="presentation" cellpadding="4" cellspacing="0">
        <tr><td style="color:#5A5A54;font-size:12px;font-weight:bold;text-transform:uppercase;letter-spacing:0.5px;padding-right:16px">Fecha</td><td style="color:#2C4A5E;font-size:14px;font-weight:bold">${fecha}</td></tr>
        <tr><td style="color:#5A5A54;font-size:12px;font-weight:bold;text-transform:uppercase;letter-spacing:0.5px;padding-right:16px">Hora</td><td style="color:#2C4A5E;font-size:14px;font-weight:bold">${hora}</td></tr>
        <tr><td style="color:#5A5A54;font-size:12px;font-weight:bold;text-transform:uppercase;letter-spacing:0.5px;padding-right:16px">Lugar</td><td style="color:#2C4A5E;font-size:14px;font-weight:bold">Planta alta de High School</td></tr>
      </table>
    </td></tr>
  </table>`;
}

function formatFechaAPI_(fechaStr) {
  try {
    const partes = String(fechaStr).split('-');
    const y = partes[0], m = partes[1], d = partes[2];
    const dias  = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
    const meses = ['enero','febrero','marzo','abril','mayo','junio','julio',
                   'agosto','septiembre','octubre','noviembre','diciembre'];
    const dt = new Date(Number(y), Number(m) - 1, Number(d));
    return `${dias[dt.getDay()]} ${d} de ${meses[Number(m)-1]} de ${y}`;
  } catch(_) { return fechaStr; }
}
