// Avisos por correo de @NDTCPF. Se publica como aplicación web de Google Apps Script.
// La app solo indica QUÉ cambio ocurrió. Este código comprueba la sesión, lee el cambio
// desde la base de datos y escribe únicamente a los responsables de esa tarea.
var DB = 'https://cpfndt-default-rtdb.firebaseio.com';
var APP = 'https://adrianjoal.github.io/cuadrilla/';
var NOMBRE = '@NDTCPF';
var ESTADO = { pendiente: 'Pendiente', curso: 'En curso', revision: 'En revisión', hecha: 'Terminada' };
var PRIORIDAD = { alta: 'Alta', media: 'Media', baja: 'Baja' };

function doGet() { return salida({ ok: true, servicio: NOMBRE }); }

function doPost(e) {
  try { return salida(procesar(JSON.parse(e.postData.contents))); }
  catch (err) { console.error(err); return salida({ ok: false, error: String(err.message || err) }); }
}

function procesar(p) {
  var id = /^[A-Za-z0-9_-]{1,60}$/;
  if (!id.test(p.bid) || !id.test(p.tid) || !Array.isArray(p.aids) || !p.aids.length || p.aids.length > 40 || !p.aids.every(function (a) { return id.test(a); }) || typeof p.token !== 'string') throw new Error('Solicitud inválida');
  // La base valida la firma del token y los permisos en cada lectura.
  var r = leer([['users'], ['tasks', p.bid, p.tid], ['boards', p.bid, 'name']].concat(p.aids.map(function (a) { return ['activity', p.bid, a]; })), p.token);
  var yo = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p.token.split('.')[1])).getDataAsString()).user_id;
  var usuarios = r[0] || {}, tarea = r[1], tablero = r[2] || '';
  if (!tarea) return { ok: true, enviados: 0 };
  var cache = CacheService.getScriptCache(), lock = LockService.getScriptLock(), cambios;
  lock.waitLock(20000);
  try {
    cambios = r.slice(3).map(function (a, i) { return a && { id: p.aids[i], uid: a.uid, tid: a.tid, type: a.type, text: String(a.text || ''), at: a.at, who: a.who || {} }; })
      .filter(function (a) { return a && a.uid === yo && a.tid === p.tid && a.type !== 'elimina' && Date.now() - a.at < 30 * 60000 && !cache.get(a.id); });
    cambios.forEach(function (a) { cache.put(a.id, '1', 21600); });
  } finally { lock.releaseLock(); }
  if (!cambios.length) return { ok: true, enviados: 0 };

  var enviados = 0, autor = (usuarios[yo] || {}).name || 'Alguien';
  Object.keys(tarea.assignees || {}).forEach(function (u) {
    var d = usuarios[u];
    if (u === yo || !d || d.status !== 'activo' || !d.email) return; // quien hizo el cambio no recibe aviso
    if (MailApp.getRemainingDailyQuota() < 1) { console.warn('Se alcanzó el máximo diario de correos'); return; }
    var c = correo(u, d, autor, tarea, tablero, cambios, p);
    MailApp.sendEmail({ to: d.email, subject: c.asunto, htmlBody: c.html, body: c.texto, name: NOMBRE });
    enviados++;
  });
  return { ok: true, enviados: enviados };
}

function correo(u, d, autor, t, tablero, cambios, p) {
  var tiene = function (x) { return cambios.some(function (c) { return c.type === x; }); };
  var asignada = cambios.some(function (c) { return c.type === 'crea' || (c.type === 'asigna' && c.who[u]); });
  var titulo = asignada ? 'Te asignaron una tarea' : tiene('estado') ? (t.status === 'hecha' ? 'Tarea terminada' : 'Cambio de estado: ' + (ESTADO[t.status] || t.status)) : tiene('detiene') ? (t.blocked ? 'Tarea detenida' : 'Tarea reanudada') : 'Tarea modificada';
  var link = APP + '#t/' + p.bid + '/' + p.tid;
  var datos = [['Tablero', tablero], ['Estado', ESTADO[t.status] || t.status], ['Fecha límite', t.due ? t.due.split('-').reverse().join('-') : 'Sin fecha'], ['Prioridad', PRIORIDAD[t.priority] || '']];
  if (t.blocked) datos.push(['Detenida por', t.blocked.reason]);
  var lista = cambios.map(function (c) { return autor + ' ' + c.text; });
  var nombre = String(d.name || '').split(' ')[0];
  var html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#17203a;max-width:560px"><div style="background:#14264b;color:#fff;padding:14px 18px;font-size:18px;font-weight:bold">' + NOMBRE + '</div><div style="border:1px solid #d5dbe6;border-top:0;padding:18px"><p style="margin:0 0 12px">Hola, ' + esc(nombre) + ':</p><p style="margin:0 0 4px">' + esc(titulo) + '</p><p style="margin:0 0 14px;font-size:20px;font-weight:bold">' + esc(t.title) + '</p><ul style="margin:0 0 14px;padding-left:20px">' + lista.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><table cellpadding="6" style="border-collapse:collapse;margin-bottom:16px">' + datos.map(function (x) { return '<tr><td style="color:#5a6680">' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td></tr>'; }).join('') + '</table>' + (asignada && t.desc ? '<p style="white-space:pre-wrap;margin:0 0 16px">' + esc(t.desc) + '</p>' : '') + '<a href="' + link + '" style="background:#14264b;color:#fff;padding:11px 18px;text-decoration:none;display:inline-block">Abrir la tarea</a></div><p style="font-size:12px;color:#5a6680">Aviso automático de ' + NOMBRE + '. Lo recibes porque eres responsable de esta tarea.</p></div>';
  return { asunto: titulo + ': ' + String(t.title).replace(/\s+/g, ' ').slice(0, 120), html: html, texto: 'Hola, ' + nombre + ':\n\n' + titulo + ': ' + t.title + '\n\n- ' + lista.join('\n- ') + '\n\n' + datos.map(function (x) { return x[0] + ': ' + x[1]; }).join('\n') + '\n\nAbrir la tarea: ' + link + '\n\nAviso automático de ' + NOMBRE + '.' };
}

function leer(rutas, token) {
  return UrlFetchApp.fetchAll(rutas.map(function (r) { return { url: DB + '/' + r.join('/') + '.json?auth=' + encodeURIComponent(token), muteHttpExceptions: true }; })).map(function (x) {
    if (x.getResponseCode() !== 200) throw new Error('Sin permiso para leer la tarea');
    return JSON.parse(x.getContentText());
  });
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function salida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// Ejecuta esta función una vez en el editor para dar los permisos. No envía correos.
function autorizar() { UrlFetchApp.fetch(DB + '/.json', { muteHttpExceptions: true }); console.log('Listo. Correos disponibles hoy: ' + MailApp.getRemainingDailyQuota()); }
