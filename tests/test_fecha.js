// Prueba de los arreglos de "Guardar fecha" / agendarEntrevista / migFechaSinCitado
// en Admisiones. Extrae las funciones reales del index.html y las corre con stubs.
// Vive fuera de docs/ a propósito: todo lo que está en docs/ se publica en internet.
const fs = require('fs');
const path = require('path');
// Relativo a este archivo, no a la máquina: el repo puede estar clonado en cualquier lado.
const ruta = path.join(__dirname, '..', 'docs', 'index.html');
const src = fs.readFileSync(ruta, 'utf8');

let ok = 0, fail = 0;
function assert(nombre, cond, extra){
  if(cond){ ok++; console.log('  ok   ' + nombre); }
  else { fail++; console.log('  FALLA ' + nombre + (extra ? '\n        ' + String(extra).slice(0,300) : '')); }
}

// Extrae desde una firma hasta el cierre de la función, contando llaves.
function extraer(firma){
  const i = src.indexOf(firma);
  if(i === -1) throw new Error('no se encontró: ' + firma);
  if(firma.startsWith('const')) return src.slice(i, src.indexOf('\n', i));
  let d = 0, j = src.indexOf('{', i);
  for(let k = j; k < src.length; k++){
    if(src[k] === '{') d++;
    else if(src[k] === '}'){ d--; if(d === 0) return src.slice(i, k + 1); }
  }
  throw new Error('sin cierre: ' + firma);
}

const piezas = [
  'const ESTADOS_PRE_ENTREVISTA',
  'const ESTADOS_CERRADOS',
  'function migFechaSinCitado()',
  'function guardarFechaDesdeDetalle(id)',
  'function agendarEntrevista(p, silencioso)'
];
const codigo = piezas.map(extraer).join('\n\n');

// ── Stubs ────────────────────────────────────────────────────────────────────
let DB, toasts, mailsEnviados, apiCalls, bloqueos, liberados, guardados, confirmResp;
const EL = {nueva:'Nueva consulta',contactado:'Contactado',hermanos:'Hermanos / Personal',citado:'Citado entrevista',entrevistado:'Entrevistado',postulado:'Postulado'};
const LUGAR_ENTREVISTA = 'Planta alta de High School';
function today(){ return '2026-12-04'; }
function formatFechaLinda(f){ return f; }
function toast(m,t){ toasts.push({m:m,t:t}); }
function saveDB(){ guardados++; }
function updateSidebarBadges(){}
function renderDashboard(){}
function openDetalle(){}
function liberarTurnoEntrevista(f,h){ liberados.push(f+' '+h); }
function bloquearTurno(f,h,a){ bloqueos.push(f+' '+h); }
function enviarMailAdmin(p,tpl,cb){ mailsEnviados.push({id:p.id,tpl:tpl}); if(cb) cb(true,'apps'); }
let apiResultado = {ok:true};
function apiCall(a,d){ apiCalls.push({a:a,d:d}); return Promise.resolve(apiResultado); }
function confirm(){ return confirmResp; }
const inputs = {};
const document = { getElementById: function(k){ return inputs[k] || null; } };

eval(codigo);

function reset(){
  toasts = []; mailsEnviados = []; apiCalls = []; bloqueos = []; liberados = [];
  guardados = 0; confirmResp = false; apiResultado = {ok:true};
  Object.keys(inputs).forEach(k => delete inputs[k]);
  DB = { postulantes: [], config: { appsScriptUrl: 'https://script.example/exec' } };
}
function ficha(extra){
  const p = Object.assign({ id:1, alumno:'Vicente Balduzzi', padre:'Mamá', email:'f@e.com',
                            curso:'2do año High School', estado:'contactado', anio:2027 }, extra||{});
  DB.postulantes.push(p);
  return p;
}
function campos(id, f, h){
  inputs['det-entf-'+id] = { value:f };
  inputs['det-enth-'+id] = { value:h };
}

console.log('\n1. Guardar fecha mueve el estado');
reset();
let p = ficha();
campos(1, '2026-12-03', '13:30');
guardarFechaDesdeDetalle(1);
assert('pasa de contactado a citado', p.estado === 'citado', p.estado);
assert('guarda la fecha y la hora', p.entFecha === '2026-12-03' && p.entHora === '13:30');
assert('queda en el historial', (p.hist||[]).some(h => h.e === 'citado' && /a mano/.test(h.nota||'')));
assert('deja una nota legible', (p.notas||[]).some(n => /pasó de «Contactado» a «Citado entrevista»/.test(n.txt)));
assert('bloquea el turno', bloqueos.length === 1 && bloqueos[0] === '2026-12-03 13:30');
assert('pide el evento de Calendar', apiCalls.length === 1 && apiCalls[0].a === 'crearEventoEntrevista');
assert('el cartel dice que pasó a Citado', /Citado entrevista/.test(toasts[0].m), toasts[0].m);
assert('NO manda el mail sin que lo confirmen', mailsEnviados.length === 0);

console.log('\n2. El mail de confirmación se pregunta, no sale solo');
reset();
p = ficha(); campos(1, '2026-12-03', '13:30');
confirmResp = true;
guardarFechaDesdeDetalle(1);
assert('si confirman, sale la plantilla citado', mailsEnviados.length === 1 && mailsEnviados[0].tpl === 'citado');
reset();
p = ficha({ email:'' }); campos(1, '2026-12-03', '13:30');
confirmResp = true;
guardarFechaDesdeDetalle(1);
assert('sin email no pregunta ni manda nada', mailsEnviados.length === 0);
assert('pero el estado avanza igual', p.estado === 'citado');

console.log('\n3. No retrocede a nadie que ya pasó la entrevista');
['entrevistado','postulado','matriculado','eoe_ingles','desiste'].forEach(function(e){
  reset();
  p = ficha({ estado:e, entFecha:'2026-11-01', entHora:'09:00' });
  campos(1, '2026-12-03', '13:30');
  guardarFechaDesdeDetalle(1);
  assert('«' + e + '» no se vuelve citado', p.estado === e, p.estado);
});
reset();
p = ficha({ estado:'entrevistado', entFecha:'2026-11-01', entHora:'09:00' });
campos(1, '2026-12-03', '13:30');
guardarFechaDesdeDetalle(1);
assert('corregir el día libera el turno viejo', liberados.length === 1 && liberados[0] === '2026-11-01 09:00');

console.log('\n4. Sin fecha no se guarda nada');
reset();
p = ficha(); campos(1, '', '13:30');
guardarFechaDesdeDetalle(1);
assert('el estado no se mueve', p.estado === 'contactado');
assert('no bloquea ningún turno', bloqueos.length === 0);
assert('no guarda', guardados === 0);
assert('avisa que falta la fecha', /Cargá el día/.test(toasts[0].m), toasts[0].m);

console.log('\n5. El fallo del Google Calendar se avisa y queda escrito');
reset();
p = ficha({ entFecha:'2026-12-03', entHora:'13:30' });
apiResultado = { ok:false, error:'No se pudo abrir el calendario de Admisiones' };
agendarEntrevista(p);
return new Promise(function(res){ setTimeout(res, 0); }).then(function(){
  assert('deja la nota con el motivo en la ficha',
    (p.notas||[]).some(n => /NO se pudo crear en el Google Calendar/.test(n.txt) && /No se pudo abrir el calendario/.test(n.txt)),
    JSON.stringify(p.notas));
  assert('avisa en pantalla', toasts.some(t => /no se pudo crear el evento/.test(t.m)), JSON.stringify(toasts));

  reset();
  p = ficha({ entFecha:'2026-12-03', entHora:'13:30' });
  apiResultado = { ok:false, error:'x' };
  agendarEntrevista(p, true);
  return new Promise(function(r){ setTimeout(r, 0); });
}).then(function(){
  assert('en el drenaje de la bandeja no llueven carteles', toasts.length === 0, JSON.stringify(toasts));
  assert('pero la nota queda igual', (p.notas||[]).some(n => /NO se pudo crear/.test(n.txt)));

  reset();
  p = ficha({ entFecha:'2026-12-03', entHora:'13:30' });
  apiResultado = { ok:true, eventId:'abc' };
  agendarEntrevista(p);
  return new Promise(function(r){ setTimeout(r, 0); });
}).then(function(){
  assert('cuando sale bien no ensucia la ficha', !(p.notas||[]).length, JSON.stringify(p.notas));
  assert('ni muestra carteles', toasts.length === 0);

  console.log('\n6. La migración repara las fichas que ya estaban mal');
  reset();
  const roto   = ficha({ id:1, estado:'contactado', entFecha:'2026-12-03', entHora:'13:30' });
  const roto2  = ficha({ id:2, estado:'hermanos',   entFecha:'2026-12-10', entHora:'10:00' });
  const sano   = ficha({ id:3, estado:'citado',     entFecha:'2026-12-11', entHora:'11:00' });
  const sinFec = ficha({ id:4, estado:'contactado' });
  const conRes = ficha({ id:5, estado:'contactado', entFecha:'2026-10-01', entHora:'09:00', entResultado:'postulado' });
  migFechaSinCitado();
  assert('repara la de Contactado con fecha', roto.estado === 'citado');
  assert('repara la de Hermanos con fecha', roto2.estado === 'citado');
  assert('no toca la que ya estaba en Citado', sano.estado === 'citado' && !(sano.notas||[]).length);
  assert('no toca la que no tiene fecha', sinFec.estado === 'contactado');
  assert('no toca la que ya tiene resultado', conRes.estado === 'contactado');
  assert('deja rastro en el historial', (roto.hist||[]).some(h => h.auto && /estado atrás/.test(h.nota||'')));
  assert('explica el cambio en una nota', (roto.notas||[]).some(n => /El sistema corrigió el estado/.test(n.txt)));
  assert('avisa cuántas corrigió', /2 entrevistas/.test(toasts[0].m), toasts[0].m);
  assert('guarda una sola vez', guardados === 1, guardados);

  console.log('\n7. Correrla de nuevo no hace nada (se guarda sola, sin bandera)');
  toasts = []; guardados = 0;
  migFechaSinCitado();
  assert('segunda pasada: no cambia nada', guardados === 0 && toasts.length === 0);

  console.log('\n' + ok + ' ok · ' + fail + ' fallas');
  process.exit(fail ? 1 : 0);
});
