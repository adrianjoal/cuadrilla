// Datos ficticios para el modo demostración.
export const DEMO_USERS = ['ana', 'luis', 'carla', 'diego', 'visita'];
const D = 864e5;
export const ymd = (d) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const foto = (hue, txt) => {
  const c = document.createElement('canvas'); c.width = 900; c.height = 600; const g = c.getContext('2d');
  const l = g.createLinearGradient(0, 0, 900, 600); l.addColorStop(0, `hsl(${hue},45%,22%)`); l.addColorStop(1, `hsl(${hue + 40},70%,52%)`); g.fillStyle = l; g.fillRect(0, 0, 900, 600);
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x < 900; x++) g.lineTo(x, 300 + Math.sin(x / 9) * 60 * Math.sin(x / 130) + Math.sin(x / 3) * 14); g.stroke();
  g.fillStyle = '#fff'; g.font = '600 34px sans-serif'; g.fillText(txt, 36, 60); g.font = '22px sans-serif'; g.fillText('Imagen de ejemplo', 36, 566);
  const t = document.createElement('canvas'); t.width = 240; t.height = 160; t.getContext('2d').drawImage(c, 0, 0, 240, 160);
  return [c.toDataURL('image/jpeg', .75), t.toDataURL('image/jpeg', .7)];
};
export function seed() {
  const now = Date.now(), T = { users: {}, boards: {}, userBoards: {}, tasks: {}, counts: {}, comments: {}, evidence: {}, files: {}, activity: {}, notif: {}, seq: {}, meta: { owner: 'ana' } };
  [['ana', 'Ana Rivas', 'admin'], ['luis', 'Luis Tapia', 'supervisor'], ['carla', 'Carla Muñoz', 'miembro'], ['diego', 'Diego Soto', 'miembro'], ['visita', 'Visita cliente', 'lector']]
    .forEach(([id, name, role]) => { T.users[id] = { name, role, email: id + '@ejemplo.cl', status: 'activo', createdAt: now - 90 * D }; });
  T.users.pedro = { name: 'Pedro Lagos', role: 'miembro', email: 'pedro@ejemplo.cl', status: 'pendiente', createdAt: now - D };
  const board = (id, name, code, color, m) => { T.boards[id] = { name, code, color, createdBy: 'ana', createdAt: now - 60 * D, members: Object.fromEntries(m.map((u) => [u, true])) }; m.forEach((u) => ((T.userBoards[u] ||= {})[id] = true)); T.tasks[id] = {}; T.counts[id] = {}; T.activity[id] = {}; T.comments[id] = {}; T.evidence[id] = {}; T.files[id] = {}; T.seq[id] = 0; };
  board('b1', 'Equipos planta', 'PLA', '#2f6fde', ['ana', 'luis', 'carla', 'diego', 'visita']);
  board('b2', 'Equipos mina', 'MIN', '#c2571a', ['ana', 'luis', 'diego']);
  let k = 0;
  const add = (b, title, st, who, due, pr, o = {}) => {
    const id = 't' + ++k, n = ++T.seq[b], age = o.age || 6, c0 = now - age * D, order = ['pendiente', 'curso', 'revision', 'hecha'], ix = order.indexOf(st), trace = {};
    for (let i = 0; i <= ix; i++) trace['x' + i] = { s: order[i], at: Math.round(c0 + (ix ? (i / ix) ** .8 * (age - (o.rest ?? 1)) * D : 0)), by: who[0] };
    T.tasks[b][id] = { n, title, desc: o.desc || '', status: st, priority: pr, assignees: Object.fromEntries(who.map((u) => [u, true])), due: due == null ? null : ymd(now + due * D), needEvidence: o.ev !== false, needReview: o.rv !== false, createdBy: 'luis', createdAt: c0, updatedAt: now - D * .3, trace,
      checklist: o.check ? Object.fromEntries(o.check.map((t, i) => ['c' + i, { text: t, done: i < (o.done || 0), ...(i < (o.done || 0) ? { by: who[0], at: now - D } : {}) }])) : null, blocked: o.blocked ? { reason: o.blocked, by: who[0], at: now - D } : null, repeat: o.repeat || null, doneAt: st === 'hecha' ? trace.x3.at : null };
    T.activity[b]['a' + id + '0'] = { tid: id, uid: 'luis', type: 'crea', text: 'creó la tarea', at: c0 };
    if (ix > 0) T.activity[b]['a' + id + '1'] = { tid: id, uid: who[0], type: 'estado', text: 'pasó la tarea a En curso', at: trace.x1.at };
    if (o.fotos) { T.evidence[b][id] = {}; T.files[b][id] = {}; o.fotos.forEach(([h, nm], i) => { const [f, th] = foto(h, nm); T.evidence[b][id]['e' + i] = { name: nm + '.jpg', type: 'image/jpeg', size: f.length * .75 | 0, by: who[0], at: now - D * .6, thumb: th }; T.files[b][id]['e' + i] = f; }); T.counts[b][id] = { e: o.fotos.length }; }
    if (o.com) { T.comments[b][id] = { m1: { uid: who[0], text: o.com, at: now - D * .5 } }; (T.counts[b][id] ||= {}).c = 1; }
  };
  add('b1', 'Ruta de vibraciones molino de bolas 1', 'curso', ['carla'], 1, 'alta', { check: ['Descanso lado libre', 'Descanso lado motor', 'Reductor', 'Motor principal', 'Cargar ruta al software'], done: 3, desc: 'Medir en carga normal. Registrar velocidad y envolvente en cada descanso.', com: 'Falta el motor, estaba detenido por cambio de turno.', repeat: 'mensual', fotos: [[210, 'Descanso lado libre']] });
  add('b1', 'Termografía sala eléctrica 3', 'revision', ['diego', 'carla'], 0, 'alta', { fotos: [[8, 'Tablero TDF-12'], [28, 'Barra fase R']], com: 'Fase R con diferencia de temperatura, sugiero reapriete.', check: ['Tableros de fuerza', 'Centro de control de motores'], done: 2 });
  add('b1', 'Muestreo de aceite reductor correa 5', 'curso', ['diego'], -2, 'media', { blocked: 'Equipo sin acceso: andamio por retirar', age: 9 });
  add('b1', 'Ultrasonido eje polea motriz', 'pendiente', ['carla'], 5, 'media', { check: ['Permiso de trabajo', 'Limpieza de superficie', 'Calibrar equipo'], done: 0, age: 2 });
  add('b1', 'Informe mensual de cumplimiento', 'pendiente', ['luis'], 7, 'alta', { ev: false, age: 3, repeat: 'mensual' });
  add('b1', 'Balanceo ventilador de tiro 2', 'hecha', ['carla', 'diego'], -4, 'alta', { fotos: [[150, 'Espectro final']], age: 14, rest: 5 });
  add('b1', 'Calibrar cámara termográfica', 'hecha', ['diego'], -8, 'baja', { fotos: [[260, 'Certificado']], age: 20, rest: 7 });
  add('b2', 'Análisis de aceite motores CAEX', 'curso', ['diego'], 3, 'alta', { check: ['CAEX 101', 'CAEX 102', 'CAEX 103', 'CAEX 104'], done: 2 });
  add('b2', 'Partículas magnéticas balde pala 2', 'pendiente', ['luis', 'diego'], 4, 'media', { age: 1 });
  add('b2', 'Inspección mandos finales', 'revision', ['luis'], 1, 'media', { fotos: [[45, 'Mando izquierdo']] });
  T.notif.luis = { n1: { text: 'Diego Soto envió a revisión: Termografía sala eléctrica 3', bid: 'b1', tid: 't2', by: 'diego', at: now - D * .4 } };
  T.notif.carla = { n1: { text: 'Luis Tapia te asignó: Ultrasonido eje polea motriz', bid: 'b1', tid: 't4', by: 'luis', at: now - D * 2 } };
  T.notif.ana = { n1: { text: 'Pedro Lagos pidió acceso', users: true, by: 'pedro', at: now - D } };
  return T;
}
