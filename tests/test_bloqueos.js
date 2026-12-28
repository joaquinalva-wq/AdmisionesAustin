// Prueba del camino completo de los horarios bloqueados: panel → hoja del Apps Script →
// formulario de las familias. Corre las funciones reales de docs/index.html y apps-script.gs
// sobre una hoja de mentira; no toca ningún dato.   node tests/test_bloqueos.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(raiz, 'docs', 'index.html'), 'utf8');
const gs = fs.readFileSync(path.join(raiz, 'apps-script.gs'), 'utf8');

let ok = 0, fail = 0;
function assert(nombre, cond, extra){
  if(cond){ ok++; console.log('  ok   ' + nombre); }
  else { fail++; console.log('  FALLA ' + nombre + (extra !== undefined ? '\n        ' + JSON.stringify(extra).slice(0,400) : '')); }
}
const esperar = ms => new Promise(r => setTimeout(r, ms || 0));

// ── Apps Script con una hoja en memoria ─────────────────────────────────────
function script(){
  const hojas = {}, eventos = [];
  let candado = false, sinCandado = 0;
  function hoja(nombre, cols){
    if(hojas[nombre]) return hojas[nombre];
    const f = [cols.slice()];
    const toco = () => { if(nombre === 'Bloqueos' && !candado) sinCandado++; };
    return hojas[nombre] = {
      f,
      getDataRange: () => ({ getValues: () => f.map(r => r.slice()) }),
      getLastRow: () => f.length,
      deleteRow: n => { toco(); f.splice(n-1, 1); },
      getRange: (r, c, n, m) => ({
        setNumberFormat(){},
        setValues: v => { toco(); v.forEach((fila, i) => { f[r-1+i] = fila.slice(); }); }
      })
    };
  }
  const p2 = n => ('0'+n).slice(-2);
  const ctx = {
    console, Date, JSON, Math, String, Number, Object, isNaN, parseInt,
    LockService: { getScriptLock: () => ({
      waitLock(){ if(candado) throw new Error('ocupado'); candado = true; }, releaseLock(){ candado = false; } }) },
    SpreadsheetApp: { flush(){}, getActiveSpreadsheet: () => ({ getSpreadsheetTimeZone: () => 'America/Argentina/Buenos_Aires' }) },
    Utilities: { formatDate: (d, z, f) => f === 'HH:mm' ? p2(d.getHours())+':'+p2(d.getMinutes())
                                                       : d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()) },
    ContentService: { MimeType: {JSON:1}, createTextOutput: t => ({ setMimeType: () => ({ t }) }) }
  };
  vm.createContext(ctx);
  vm.runInContext(gs, ctx);
  ctx.getOrCreate_ = hoja;
  ctx.marcasDeBloqueos_ = () => ({});
  ctx.crearEventoBloqueo_ = (f, h) => { eventos.push('+'+f+' '+h); return true; };
  ctx.borrarEventoBloqueo_ = (f, h) => { eventos.push('-'+f+' '+h); };
  return {
    pedir: (action, data) => JSON.parse(ctx.handleAPI_({ postData: { contents: JSON.stringify({ action, data }) } }).t),
    filas: () => hoja('Bloqueos', vm.runInContext('COLS_BLOQUEOS', ctx)).f.slice(1),
    hoja, eventos, sinCandado: () => sinCandado
  };
}

// ── Panel / formulario ──────────────────────────────────────────────────────
function extraer(firma){
  const i = html.indexOf('\n' + firma) + 1;
  if(!i) throw new Error('no se encontró: ' + firma);
  if(/^(const|let)/.test(firma) && !/\{$/.test(firma)) return html.slice(i, html.indexOf('\n', i));
  const cierre = /^const/.test(firma) ? '\n};\n' : '\n}\n';
  return html.slice(i, html.indexOf(cierre, i) + cierre.length);
}
const PIEZAS = [
  'const EL =', 'function toDateStr(', 'const ESTADOS_PRE_ENTREVISTA', 'const ESTADOS_POST_ENTREVISTA', 'const ESTADOS_CERRADOS',
  'const TOMBSTONE_DIAS', 'const MERGE_COLS = {', 'const _inboxHechos', 'let _nubeBajada', 'let _sig', 'let _pubBloq ',
  'let _pubBloqOtra', 'let _pubBloqPend', 'let agendaLista', 'let _agendaPedido', 'let calAviso',
  'let calTurnosReservados', 'let calBloqueos',
  'function _mapaDe(', 'function primeSig(', 'function stampChanges(', 'function _fundir(', 'function mergeRemoto(',
  'async function fsGet(', 'async function fsSave(',
  'function registrarAutoAgenda(', 'function fichaParaAutoAgenda(', 'function normNombrePersona(', 'async function procesarInbox(',
  'function slotFecha(', 'function slotHora(', 'function esBloqueoEntrevista(', 'function entrevistaViva(', 'function entrevistaCaida(',
  'function alinearBloqueos(', 'function publicarBloqueos(', 'function ponerAlDiaBloqueos(', 'function bloquearTurno(',
  'function soltarEntrevistaFutura(', 'function liberarTurnoEntrevista(', 'function fechasEntre(',
  'async function guardarBloqueo(', 'function avisarPublicacionBloqueos(', 'async function quitarBloqueo(', 'function renderListaBloqueos(',
  'function conTimeout(', 'async function cargarAgenda(', 'async function tomarTurnoPublico(', 'function soltarTurnoPublico('
];
const codigoPanel = PIEZAS.map(extraer).join('\n');

function panel(sc, postulantes, bloqueos){
  const estado = { toasts:[], confirmar:true, confirmado:null, llamadas:[], caido:false, escrituras:0, eventos:[] };
  const campos = {};
  const ctx = {
    console, Date, JSON, Math, setTimeout, Promise, Object, String, Number, Set, isNaN,
    _authUser: {email:'x'}, _subidaPendiente:false,
    FS_BASE:'base', FS_COL:'c', FS_DOC:'d', FS_INBOX:'inbox', _fsLastSavedTs:0,
    DB: { postulantes: postulantes||[], bloqueos: bloqueos||[], config:{appsScriptUrl:'x'}, _meta:{}, _del:{}, nextId:100 },
    today: () => '2027-01-04',
    esc: s => String(s==null?'':s).replace(/</g,'&lt;'),
    formatFechaLinda: f => f,
    toast: (m,t) => estado.toasts.push([t,m]),
    confirm: m => { estado.confirmado = m; return estado.confirmar; },
    closeM(){}, renderAdminCal(){}, primeraVez:0,
    saveLocalOnly(){}, fsToken: async () => 'tk', updateSyncStatus(){},
    agendarEntrevista(p){ ctx.bloquearTurno(p.entFecha, p.entHora, p.alumno); },
    cancelarEventoEntrevista: (f,h) => { estado.eventos.push(f+' '+h); return Promise.resolve({ok:true}); },
    pedirPlantillas: () => Promise.resolve(), dispRemotaDesdeCache(){}, aplicarDispRemota(){},
    apiCall: async (a, d) => {
      await esperar(1); estado.llamadas.push(a);
      if(estado.caido) return {ok:false, error:'Failed to fetch'};
      return sc.pedir(a, d);
    },
    document: { getElementById: id => campos[id] || null }
  };
  ctx.saveDB = () => ctx.stampChanges();
  vm.createContext(ctx);
  vm.runInContext(codigoPanel + '\n_nubeBajada = true; primeSig();', ctx);
  // El reloj del panel también es de mentira: sin esto las fechas fijas vencen solas.
  return { ctx, estado, campos, ver: e => vm.runInContext(e, ctx) };
}
function modal(p, desde, hasta, hora, motivo){
  p.campos['blq-fecha'] = {value:desde}; p.campos['blq-fecha-fin'] = {value:hasta||''};
  p.campos['blq-hora'] = {value:hora||'*'}; p.campos['blq-motivo'] = {value:motivo||''};
  return p.ctx.guardarBloqueo();
}
const ficha = (id, alumno, f, h, x) => Object.assign({id, alumno, email:'f'+id+'@e.com', estado:'citado', entFecha:f, entHora:h, hist:[], notas:[]}, x||{});
const claves = sc => sc.filas().map(r => r[0]+' '+r[1]).sort();

(async function(){
  // Fechas futuras respecto del reloj real que usa el script (tomarTurno_ rechaza pasadas)
  const A = new Date().getFullYear() + 2;
  const d = (m, dd) => A+'-'+m+'-'+dd;

  console.log('\n1. Bloquear un rango: el caso que falló');
  let sc = script(), p = panel(sc);
  await modal(p, d('01','10'), d('01','27'));
  assert('los 18 días llegan a la hoja', claves(sc).length === 18, claves(sc));
  assert('en un solo pedido', p.estado.llamadas.join() === 'sincronizarBloqueos', p.estado.llamadas);
  assert('siempre con la hoja reservada', sc.sinCandado() === 0);
  assert('avisa que las familias ya no lo ven', p.estado.toasts.slice(-1)[0][0] === 'ok', p.estado.toasts);
  assert('crea los eventos en Google Calendar', sc.eventos.length === 18);
  assert('las familias los reciben sin el motivo', sc.pedir('getBloqueos').bloqueos.every(b => Object.keys(b).join() === 'Fecha,Hora'));

  console.log('\n2. Reponer lo que se había perdido');
  sc.hoja('Bloqueos').f.splice(2, 16);           // quedan dos, como en producción
  assert('la hoja queda como estaba hoy', claves(sc).length === 2);
  await p.ctx.ponerAlDiaBloqueos();
  assert('entrar al panel repone los que faltan', claves(sc).length === 18);
  sc.hoja('Bloqueos').f.splice(2, 16);
  await modal(p, d('01','10'), d('01','27'));
  assert('volver a bloquearlo también', claves(sc).length === 18);
  await p.ctx.ponerAlDiaBloqueos();
  assert('repetir no duplica', claves(sc).length === 18);

  console.log('\n3. Si no llega, lo dice y reintenta');
  sc = script(); p = panel(sc);
  p.estado.caido = true;
  await modal(p, d('02','01'));
  assert('no dice que está publicado', p.estado.toasts.slice(-1)[0][0] === 'err', p.estado.toasts);
  assert('queda pendiente', p.ver('_pubBloqPend') === true);
  p.estado.caido = false;
  await p.ctx.publicarBloqueos();
  assert('el reintento lo publica', claves(sc).length === 1 && p.ver('_pubBloqPend') === false);

  console.log('\n4. Validaciones y avisos al bloquear');
  sc = script(); p = panel(sc, [ficha(1,'Ana',d('03','02'),'09:00'), ficha(2,'Beto',d('03','03'),'09:00',{estado:'desiste'})]);
  await modal(p, d('03','05'), d('03','01'));
  assert('«Hasta» anterior a «Desde» no bloquea nada', p.ctx.DB.bloqueos.length === 0 && /anterior/.test(p.estado.toasts[0][1]));
  await modal(p, '2020-01-01', '2020-01-05');
  assert('un período pasado tampoco', p.ctx.DB.bloqueos.length === 0);
  p.estado.confirmar = false;
  await modal(p, d('03','01'), d('03','04'));
  assert('avisa qué entrevistas hay, sin las de casos cerrados', /Ana/.test(p.estado.confirmado) && !/Beto/.test(p.estado.confirmado));
  assert('si cancelan, no bloquea', p.ctx.DB.bloqueos.length === 0);

  console.log('\n5. Quitar un día no libera las entrevistas de ese día');
  sc = script(); p = panel(sc, [ficha(1,'Ana',d('03','02'),'09:00')]);
  await p.ctx.ponerAlDiaBloqueos();
  await modal(p, d('03','02'));
  assert('conviven el día y la entrevista', claves(sc).length === 2, claves(sc));
  await esperar(5);
  await p.ctx.quitarBloqueo(d('03','02'), '*');
  assert('queda sólo la entrevista', claves(sc).join() === d('03','02')+' 09:00', claves(sc));
  assert('la entrevista no figura en la lista del modal', /Sin bloqueos/.test(p.ctx.renderListaBloqueos()));

  console.log('\n6. Bloquear a mano el horario de una entrevista');
  await modal(p, d('03','02'), '', '09:00', 'Reunión');
  p.ctx.DB.postulantes[0].entFecha = d('03','09');
  p.ctx.bloquearTurno(d('03','09'), '09:00');
  await p.ctx.publicarBloqueos();
  assert('sigue bloqueado aunque la entrevista se mueva', claves(sc).join() === [d('03','02')+' 09:00', d('03','09')+' 09:00'].join(), claves(sc));

  console.log('\n7. Hermanos en el mismo turno');
  sc = script(); p = panel(sc, [ficha(1,'Ana',d('04','01'),'10:00'), ficha(2,'Beto',d('04','01'),'10:00')]);
  await p.ctx.ponerAlDiaBloqueos();
  const h1 = p.ctx.DB.postulantes[0];
  await esperar(5);
  h1.estado = 'desiste'; p.ctx.soltarEntrevistaFutura(h1); await p.ctx.publicarBloqueos();
  assert('si uno desiste, el turno sigue ocupado', claves(sc).length === 1);
  await esperar(5);
  p.ctx.DB.postulantes.length = 0; p.ctx.soltarEntrevistaFutura(ficha(2,'Beto',d('04','01'),'10:00')); await p.ctx.publicarBloqueos();
  assert('sin ninguno, se libera', claves(sc).length === 0, claves(sc));
  assert('y se borra el evento del calendario', p.estado.eventos.length === 2);

  console.log('\n8. Una familia toma un horario');
  sc = script();
  const slot = {fecha:d('05','05'), hora:'09:00'};
  p = panel(sc);
  assert('libre → ok', await p.ctx.tomarTurnoPublico(slot,'Ana') === 'ok');
  assert('la misma familia reintenta → ok, sin duplicar', await p.ctx.tomarTurnoPublico(slot,'Ana') === 'ok' && sc.filas().length === 1);
  assert('otra familia → ocupado', await p.ctx.tomarTurnoPublico(slot,'Beto') === 'ocupado');
  await p.ctx.soltarTurnoPublico(slot,'Beto');
  assert('otra familia no puede soltarlo', sc.filas().length === 1);
  await p.ctx.publicarBloqueos();
  assert('el panel no borra una reserva que todavía no incorporó', sc.filas().length === 1);
  await modal(p, d('05','06'));
  assert('día bloqueado después de abrir la página → ocupado', await p.ctx.tomarTurnoPublico({fecha:d('05','06'),hora:'09:00'},'Ana') === 'ocupado');
  p.estado.caido = true;
  assert('sin conexión → falla, no «ok»', await p.ctx.tomarTurnoPublico(slot,'Ana') === 'falla');
  p.estado.caido = false;
  await p.ctx.soltarTurnoPublico(slot,'Ana');
  assert('la propia sí se suelta', claves(sc).join() === d('05','06')+' *', claves(sc));
  sc.hoja('Disponibilidad',['Clave','Horarios']).f.push(['1,2'.slice(0,1),'08:00']);
  assert('un horario que ya no se ofrece → ocupado', await p.ctx.tomarTurnoPublico({fecha:d('05','07'),hora:'23:00'},'Ana') === 'ocupado');

  console.log('\n9. Horario liberado y vuelto a tomar antes de publicar');
  sc = script(); p = panel(sc, [ficha(1,'Ana',d('06','01'),'10:00')]);
  await p.ctx.ponerAlDiaBloqueos();
  p.ctx.DB.postulantes[0].entResultado = 'no_asistio';
  await esperar(5);
  p.ctx.liberarTurnoEntrevista(d('06','01'),'10:00'); await p.ctx.publicarBloqueos();
  await esperar(5);
  await p.ctx.tomarTurnoPublico({fecha:d('06','01'),hora:'10:00'},'Carla');
  await p.ctx.publicarBloqueos();
  assert('no se le borra a la familia nueva', sc.filas().length === 1 && /Carla/.test(sc.filas()[0][2]), sc.filas());

  console.log('\n10. El calendario de la familia');
  sc = script(); p = panel(sc);
  await modal(p, d('07','01'));
  ['cal-loading','cal-error','reag-cal-loading','reag-cal-error'].forEach(k => p.campos[k] = {style:{}, innerHTML:'', textContent:''});
  let dibujos = [];
  const dibujar = () => dibujos.push([p.ver('agendaLista'), p.ver('calBloqueos.length')]);
  await p.ctx.cargarAgenda('', dibujar);
  assert('no ofrece nada hasta tener los datos', dibujos[0][0] === false && dibujos.slice(-1)[0].join() === 'true,1', dibujos);
  p.estado.caido = true; dibujos = [];
  await p.ctx.cargarAgenda('reag-', dibujar);
  assert('si no los puede leer, no ofrece horarios', dibujos.every(x => x[0] === false));
  assert('y lo dice, con botón para reintentar', p.campos['reag-cal-error'].style.display === 'block' && /cargarTurnosReag\(\)/.test(p.campos['reag-cal-error'].innerHTML));

  console.log('\n11. La nube');
  sc = script(); p = panel(sc, [ficha(1,'Ana',d('08','01'),'10:00')]);
  let escrituras = 0;
  p.ctx.fetch = async (u, o) => { if(o && o.method === 'PATCH') escrituras++; return {ok:false, status:503}; };
  assert('si no se puede leer, no se escribe encima', (await p.ctx.fsSave()) === false && escrituras === 0);
  p.ver('_nubeBajada = false');
  assert('sin la nube no se liberan horarios', p.ctx.alinearBloqueos() === false);

  console.log('\n12. La bandeja de postulaciones');
  const docs = regs => regs.map((r, i) => ({ name:'n'+i, fields:{ data:{ stringValue: JSON.stringify({postulantes:[r]}) } } }));
  async function bandeja(fichas, reg){
    sc = script(); p = panel(sc, fichas);
    ['guardarAdjuntos','renderDashboard','updateSidebarBadges'].forEach(k => { p.ctx[k] = p.ctx[k] || function(){}; });
    p.ctx.fetch = async (u, o) => o && o.method === 'DELETE' ? {ok:false} : {ok:true, json: async () => ({documents: docs([reg])})};
    await p.ctx.procesarInbox(); await p.ctx.publicarBloqueos();
    return p.ctx.DB.postulantes;
  }
  const reag = {__reagenda:true, id:1, alumno:'Ana', email:'f1@e.com', entFecha:d('09','02'), entHora:'11:00'};
  let ps = await bandeja([ficha(1,'Ana',d('09','01'),'10:00')], reag);
  assert('reagenda: toma el nuevo y suelta el viejo', ps[0].entFecha === d('09','02') && claves(sc).join() === d('09','02')+' 11:00', claves(sc));
  const notas = ps[0].notas.length;
  await p.ctx.procesarInbox();
  assert('leer dos veces el mismo registro no lo repite', ps[0].notas.length === notas);
  ps = await bandeja([ficha(1,'Ana','','',{estado:'pendiente_dg'})], reag);
  assert('un caso en Dirección General no vuelve a Citado', ps[0].estado === 'pendiente_dg' && ps[0].entFecha === d('09','02'));
  const post = {alumno:'Ana', email:'f1@e.com', estado:'citado', entFecha:d('09','03'), entHora:'09:00'};
  ps = await bandeja([ficha(1,'Ana',d('09','01'),'10:00')], post);
  assert('reenviar el formulario con otro día actualiza la entrevista', ps.length === 1 && ps[0].entFecha === d('09','03') && claves(sc).join() === d('09','03')+' 09:00', claves(sc));
  ps = await bandeja([ficha(1,'Ana','','',{estado:'no_queremos'})], post);
  assert('un caso cerrado no se reabre, pero avisa', ps[0].estado === 'no_queremos' && /caso está cerrado/.test(ps[0].notas[0].txt));

  console.log('\n' + ok + ' ok · ' + fail + ' fallas');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
