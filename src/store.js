import { useEffect, useState } from 'preact/hooks';
import { db, NOW, inc } from './backend.js';
import { ymd } from './demo.js';

export { ymd };
export const STATUS = ['pendiente', 'curso', 'revision', 'hecha'];
export const SL = { pendiente: 'Pendiente', curso: 'En curso', revision: 'En revisión', hecha: 'Terminada' };
export const PL = { alta: 'Alta', media: 'Media', baja: 'Baja' };
export const RL = { admin: 'Administrador', supervisor: 'Supervisor', miembro: 'Miembro', lector: 'Solo lectura' };
export const REP = { semanal: 'Cada semana', quincenal: 'Cada 15 días', mensual: 'Cada mes' };
export const MAX_FILE = 7 * 1024 * 1024;

export const S = { ready: false, auth: null, me: null, users: {}, boards: {}, tasks: {}, counts: {}, notif: {}, online: true, toasts: [], loaded: false };
const subs = new Set(); let queued = false;
export const emit = () => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; subs.forEach((f) => f({})); }); };
export function useStore() { const [, f] = useState({}); useEffect(() => { subs.add(f); f({}); return () => subs.delete(f); }, []); return S; }

let toastId = 0;
export function toast(text, bad) { const t = { id: ++toastId, text, bad }; S.toasts = [...S.toasts.slice(-2), t]; emit(); setTimeout(() => { S.toasts = S.toasts.filter((x) => x !== t); emit(); }, bad ? 6500 : 3500); }
const write = (o) => db.update(o).then(() => { mail(o); return true; }, (e) => { toast(/permission/i.test(e.message) ? 'Tu perfil no permite hacer este cambio.' : 'No se guardó: ' + e.message, true); return false; });

// ---------- Avisos por correo ----------
// Se envía el identificador de cada cambio; el servicio de correo lee el resto desde la base.
// Asignaciones y estados salen de inmediato; las ediciones se agrupan para no llenar el correo.
const outbox = {}; let lastToken = '';
function mail(o) {
  if (!db.mail) return;
  for (const k in o) { const m = k.match(/^activity\/([^/]+)\/([^/]+)$/), a = o[k]; if (!m || !a || a.type === 'elimina' || a.from) continue;
    const q = (outbox[m[1] + '/' + a.tid] ||= { bid: m[1], tid: a.tid, aids: [] }), fast = !['edita', 'evidencia'].includes(a.type);
    if (q.aids.length < 40) q.aids.push(m[2]); q.fast ||= fast; clearTimeout(q.timer); q.timer = setTimeout(flush, q.fast ? 1500 : 45000, m[1] + '/' + a.tid);
    db.token().then((t) => { lastToken = t; }, () => {}); }
}
async function flush(k, leaving) {
  const q = outbox[k]; if (!q) return; delete outbox[k]; clearTimeout(q.timer);
  try { const token = leaving ? lastToken : await db.token(); if (!token) return;
    const r = await fetch(db.mail, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token, bid: q.bid, tid: q.tid, aids: q.aids }) }), j = await r.json();
    if (!j.ok) console.warn('Aviso por correo:', j.error); } catch (e) { console.warn('Aviso por correo:', e.message); }
}
addEventListener('pagehide', () => Object.keys(outbox).forEach((k) => flush(k, true)));

// ---------- Sesión y suscripciones ----------
let offs = [], perBoard = {};
const stop = () => { offs.forEach((f) => f()); offs = []; Object.values(perBoard).forEach((l) => l.forEach((f) => f())); perBoard = {}; Object.assign(S, { users: {}, boards: {}, tasks: {}, counts: {}, notif: {}, loaded: false }); };
let offMe = null;
export function start() {
  db.onOnline((v) => { S.online = v; emit(); });
  db.onUser((u) => {
    offMe?.(); offMe = null; stop(); S.auth = u; S.me = null; S.ready = !u;
    if (u) { let key = '';
      offMe = db.on('users/' + u.uid, (me) => {
        S.me = me ? { ...me, id: u.uid } : null; S.ready = true;
        const k = me ? me.status + me.role : ''; if (k !== key) { key = k; stop(); if (me?.status === 'activo') listen(); }
        emit();
      }, null, () => { S.ready = true; emit(); });
    }
    emit();
  });
}
function listen() {
  const id = S.me.id;
  offs.push(db.on('users', (v) => { S.users = v || {}; emit(); }));
  offs.push(db.on('notif/' + id, (v) => { S.notif = v || {}; emit(); }, { last: 60 }));
  const sync = (ids) => {
    for (const b in perBoard) if (!ids.includes(b)) { perBoard[b].forEach((f) => f()); delete perBoard[b]; delete S.boards[b]; delete S.tasks[b]; delete S.counts[b]; }
    for (const b of ids) if (!perBoard[b]) {
      const gone = () => { perBoard[b]?.forEach((f) => f()); delete perBoard[b]; delete S.boards[b]; delete S.tasks[b]; emit(); };
      perBoard[b] = [];
      perBoard[b].push(db.on('boards/' + b, (v) => { if (v) S.boards[b] = { ...v, id: b }; else delete S.boards[b]; emit(); }, null, gone));
      perBoard[b].push(db.on('tasks/' + b, (v) => { S.tasks[b] = {}; for (const t in v || {}) S.tasks[b][t] = { ...v[t], id: t, bid: b }; emit(); if (S.me?.role === 'admin') Object.values(S.tasks[b]).forEach((t) => { if (t.from) setTimeout(() => S.tasks[b]?.[t.id]?.from && finishMove(t), 4000); }); }, null, gone));
      perBoard[b].push(db.on('counts/' + b, (v) => { S.counts[b] = v || {}; emit(); }, null, gone));
    }
    S.loaded = true; emit();
  };
  offs.push(S.me.role === 'admin' ? db.on('boards', (v) => sync(Object.keys(v || {}))) : db.on('userBoards/' + id, (v) => sync(Object.keys(v || {}))));
}

export async function register(name, email, pw) {
  const uid = await db.signUp(email, pw);
  const base = { name, email: email.toLowerCase(), createdAt: NOW };
  const owner = await db.get('meta/owner');
  if (!owner) await db.update({ 'meta/owner': uid, ['users/' + uid]: { ...base, role: 'admin', status: 'activo' } });
  else await db.update({ ['users/' + uid]: { ...base, role: 'miembro', status: 'pendiente' } });
}
export const requestAccess = async (name) => {
  const { uid, email } = S.auth; const owner = await db.get('meta/owner');
  const o = { ['users/' + uid]: { name, email, createdAt: NOW, role: owner ? 'miembro' : 'admin', status: owner ? 'pendiente' : 'activo' } };
  if (!owner) o['meta/owner'] = uid; return write(o);
};

// ---------- Permisos y consultas ----------
export const isBoss = () => S.me?.role === 'admin' || S.me?.role === 'supervisor';
export const canWork = () => S.me && S.me.role !== 'lector';
export const isMine = (t) => t.createdBy === S.me.id || !!t.assignees?.[S.me.id];
export const canEdit = (t) => isBoss() || (canWork() && isMine(t) && t.status !== 'hecha');
export const today = () => ymd(Date.now());
export const isLate = (t) => t.status !== 'hecha' && t.due && t.due < today();
export const evs = (t) => S.counts[t.bid]?.[t.id]?.e || 0;
export const coms = (t) => S.counts[t.bid]?.[t.id]?.c || 0;
export const boardList = () => Object.values(S.boards).filter((b) => !b.archived).sort((a, b) => a.name.localeCompare(b.name));
export const allTasks = () => boardList().flatMap((b) => Object.values(S.tasks[b.id] || {}));
export const nameOf = (u) => S.users[u]?.name || 'Usuario';
export const code = (t) => (S.boards[t.bid]?.code || '') + '-' + (t.n || 's/n');
export const members = (bid) => Object.keys(S.boards[bid]?.members || {}).filter((u) => S.users[u]?.status === 'activo').sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
export const assignable = (bid) => members(bid).filter((u) => S.users[u].role !== 'lector');
export const isMember = (bid, u) => !!S.boards[bid]?.members?.[u];
// A quién se puede asignar: los jefes ven a todos los usuarios activos; el resto, a los del tablero.
export const candidates = (bid) => !isBoss() ? assignable(bid) : Object.keys(S.users).filter((u) => S.users[u].status === 'activo' && S.users[u].role !== 'lector').sort((a, b) => isMember(bid, b) - isMember(bid, a) || nameOf(a).localeCompare(nameOf(b)));
const PO = { alta: 0, media: 1, baja: 2 };
export const byDue = (a, b) => (a.due || '9').localeCompare(b.due || '9') || PO[a.priority] - PO[b.priority] || a.createdAt - b.createdAt;
export const segments = (t) => {
  const l = Object.values(t.trace || {}).sort((a, b) => a.at - b.at); const end = t.status === 'hecha' ? (t.doneAt || Date.now()) : Date.now();
  return l.map((x, i) => ({ ...x, to: Math.max(x.at, l[i + 1]?.at ?? end) })).filter((x, i) => !(x.s === 'hecha' && i === l.length - 1));
};

// ---------- Acciones ----------
const act = (o, t, type, text, who) => { o[`activity/${t.bid}/${db.key()}`] = { tid: t.id, uid: S.me.id, type, text, at: NOW, ...(who?.length ? { who: Object.fromEntries(who.map((u) => [u, true])) } : {}) }; return o; };
const tell = (o, t, who, text) => { new Set(who).forEach((u) => { if (u && u !== S.me.id && S.users[u]) o[`notif/${u}/${db.key()}`] = { text: `${S.me.name} ${text}: ${t.title}`.slice(0, 300), bid: t.bid, tid: t.id, by: S.me.id, at: NOW }; }); return o; };
const people = (t) => [...Object.keys(t.assignees || {}), t.createdBy];
const bosses = (bid) => members(bid).filter((u) => ['admin', 'supervisor'].includes(S.users[u].role));
// Quien recibe una tarea entra al tablero, para que pueda verla.
const join = (o, bid, ids) => { if (isBoss()) ids.forEach((u) => { if (S.users[u]?.status === 'activo' && !isMember(bid, u)) { o[`boards/${bid}/members/${u}`] = true; o[`userBoards/${u}/${bid}`] = true; } }); return o; };
const P = (t) => `tasks/${t.bid}/${t.id}`;

export async function createTask(f, quiet) {
  const n = await Promise.race([db.txn('seq/' + f.bid, (v) => (v || 0) + 1).catch(() => null), new Promise((r) => setTimeout(r, 5000, null))]);
  const t = { ...f, id: db.key() }; const { bid, id, ...body } = t;
  const o = { [P(t)]: { ...body, n, status: 'pendiente', createdBy: S.me.id, createdAt: NOW, updatedAt: NOW, trace: { [db.key()]: { s: 'pendiente', at: NOW, by: S.me.id } } } };
  act(o, t, 'crea', quiet ? 'creó la tarea por repetición' : 'creó la tarea'); tell(o, t, Object.keys(f.assignees || {}), 'te asignó'); join(o, bid, Object.keys(f.assignees || {}));
  return (await write(o)) && t;
}
export function patch(t, fields, text) {
  const o = { [P(t) + '/updatedAt']: NOW }; for (const k in fields) o[`${P(t)}/${k}`] = fields[k];
  if (text) act(o, t, 'edita', text); return write(o);
}
export function setAssignees(t, ids) {
  const old = Object.keys(t.assignees || {}), add = ids.filter((u) => !old.includes(u)), rem = old.filter((u) => !ids.includes(u));
  if (!add.length && !rem.length) return;
  const o = { [P(t) + '/assignees']: ids.length ? Object.fromEntries(ids.map((u) => [u, true])) : null, [P(t) + '/updatedAt']: NOW };
  act(o, t, 'asigna', [add.length && 'asignó a ' + add.map(nameOf).join(', '), rem.length && 'quitó a ' + rem.map(nameOf).join(', ')].filter(Boolean).join(' y '), add);
  tell(o, t, add, 'te asignó'); join(o, t.bid, add); return write(o);
}
const shift = (due, r) => { const d = new Date((due || today()) + 'T12:00'); if (r === 'mensual') { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } else d.setDate(d.getDate() + (r === 'semanal' ? 7 : 15)); return ymd(d); };
export async function setStatus(t, s, note) {
  if (s === t.status) return true;
  if (!canEdit(t)) { toast(t.status === 'hecha' ? 'La tarea está terminada. Un supervisor puede reabrirla.' : 'Solo la mueven sus responsables o un supervisor.', true); return false; }
  if (s === 'hecha' && t.needReview && !isBoss()) { if (t.status === 'revision') { toast('La cierra un supervisor. Ya está en revisión.', true); return false; } s = 'revision'; }
  if ((s === 'hecha' || s === 'revision') && t.needEvidence && !evs(t)) { toast('Falta la evidencia. Adjunta una foto o archivo antes de seguir.', true); return false; }
  if ((s === 'hecha' || s === 'revision') && t.blocked) { toast('La tarea está detenida. Reanúdala primero.', true); return false; }
  const o = { [P(t) + '/status']: s, [P(t) + '/updatedAt']: NOW, [`${P(t)}/trace/${db.key()}`]: { s, at: NOW, by: S.me.id }, [P(t) + '/doneAt']: s === 'hecha' ? NOW : null };
  const back = t.status === 'revision' && s === 'curso' && note, ok = s === 'hecha' && t.needReview;
  const again = s === 'hecha' && t.repeat && !t.next; if (again) o[P(t) + '/next'] = true;
  act(o, t, 'estado', back ? 'devolvió la tarea: ' + note : ok ? 'aprobó y cerró la tarea' : 'pasó la tarea a ' + SL[s]);
  if (s === 'revision') tell(o, t, bosses(t.bid), 'envió a revisión'); else if (back) tell(o, t, people(t), `devolvió (${note})`); else if (s === 'hecha') tell(o, t, people(t), 'cerró');
  if (!(await write(o))) return false;
  toast(s === 'revision' ? 'Enviada a revisión' : back ? 'Devuelta con observación' : 'Pasó a ' + SL[s]);
  if (again) {
    const nt = await createTask({ bid: t.bid, title: t.title, desc: t.desc || '', priority: t.priority, assignees: t.assignees || null, due: shift(t.due, t.repeat), needEvidence: t.needEvidence, needReview: t.needReview, repeat: t.repeat, checklist: t.checklist ? Object.fromEntries(Object.entries(t.checklist).map(([k, c]) => [k, { text: c.text, done: false }])) : null }, true);
    if (nt) { toast('Se creó la próxima para el ' + fmtDate(nt.due)); }
  }
  return true;
}
export function setBlocked(t, reason) {
  const o = { [P(t) + '/blocked']: reason ? { reason, by: S.me.id, at: NOW } : null, [P(t) + '/updatedAt']: NOW };
  act(o, t, 'detiene', reason ? 'detuvo la tarea: ' + reason : 'reanudó la tarea'); if (reason) tell(o, t, [...people(t), ...bosses(t.bid)], `detuvo (${reason})`); return write(o);
}
export const checkItem = (t, id, done) => patch(t, { [`checklist/${id}/done`]: done, [`checklist/${id}/by`]: done ? S.me.id : null, [`checklist/${id}/at`]: done ? NOW : null }, (done ? 'completó' : 'desmarcó') + ' «' + t.checklist[id].text + '»');
export const addItem = (t, text) => patch(t, { ['checklist/' + db.key()]: { text, done: false } });
export const delItem = (t, id) => patch(t, { ['checklist/' + id]: null });
export function comment(t, text) { const o = { [`comments/${t.bid}/${t.id}/${db.key()}`]: { uid: S.me.id, text, at: NOW }, [`counts/${t.bid}/${t.id}/c`]: inc(1) }; tell(o, t, people(t), 'comentó en'); return write(o); }
export const delComment = (t, id) => write({ [`comments/${t.bid}/${t.id}/${id}`]: null, [`counts/${t.bid}/${t.id}/c`]: inc(-1) });
export async function removeTask(t) { const o = { [P(t)]: null }; for (const k of ['comments', 'evidence', 'files', 'counts']) o[`${k}/${t.bid}/${t.id}`] = null; act(o, t, 'elimina', `eliminó la tarea ${code(t)} ${t.title}`); return write(o); }

const readURL = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const draw = (max, q) => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, im.width * k | 0); c.height = Math.max(1, im.height * k | 0); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
    return [draw(1600, .78), draw(240, .7)];
  } finally { URL.revokeObjectURL(url); }
}
export async function upload(t, file) {
  let data, thumb = null, type = file.type || 'application/octet-stream', name = file.name;
  if (/^image\/(?!svg)/.test(type)) { try { [data, thumb] = await shrink(file); type = 'image/jpeg'; name = name.replace(/\.\w+$/, '') + '.jpg'; } catch { /* formato que el navegador no abre: se guarda tal cual */ } }
  if (!data) { if (file.size > MAX_FILE) { toast(`${file.name} pesa ${(file.size / 1048576).toFixed(1)} MB. El máximo es 7 MB.`, true); return false; } data = await readURL(file); }
  const id = db.key(), o = { [`evidence/${t.bid}/${t.id}/${id}`]: { name, type, size: Math.round((data.length - data.indexOf(',')) * .75), by: S.me.id, at: NOW, thumb }, [`files/${t.bid}/${t.id}/${id}`]: data, [`counts/${t.bid}/${t.id}/e`]: inc(1) };
  act(o, t, 'evidencia', 'adjuntó ' + name); return write(o);
}
export const delEvidence = (t, id, name) => write(act({ [`evidence/${t.bid}/${t.id}/${id}`]: null, [`files/${t.bid}/${t.id}/${id}`]: null, [`counts/${t.bid}/${t.id}/e`]: inc(-1) }, t, 'evidencia', 'quitó ' + name));
export const getFile = async (t, id) => (await db.get(`files/${t.bid}/${t.id}/${id}`)) || (t.from ? db.get(`files/${t.from}/${t.id}/${id}`) : null);

// ---------- Mover a otro tablero (administrador) ----------
export const findTask = (bid, id) => S.tasks[bid]?.[id] || Object.values(S.tasks).map((b) => b[id]).find(Boolean);
const byTid = (bid, id) => new Promise((ok, no) => { let off, end = false; off = db.on('activity/' + bid, (v) => { if (end) return; end = true; ok(v || {}); setTimeout(() => off?.()); }, { by: 'tid', eq: id }, no); });
export async function moveTask(t, bid) {
  if (S.me.role !== 'admin' || bid === t.bid || !S.boards[bid]) return false;
  if (t.from) { toast('Aún se están moviendo los archivos de esta tarea. Espera un momento.', true); return false; }
  try {
    const [task, com, ev, cnt, hist, old, n] = await Promise.all([db.get(P(t)), db.get(`comments/${t.bid}/${t.id}`), db.get(`evidence/${t.bid}/${t.id}`), db.get(`counts/${t.bid}/${t.id}`), byTid(t.bid, t.id), byTid(bid, t.id), db.txn('seq/' + bid, (v) => (v || 0) + 1)]);
    if (!task) return false;
    const nt = { ...t, bid, n }, o = { [P(t)]: null, [P(nt)]: { ...task, n, from: t.bid, updatedAt: NOW } };
    for (const [k, v] of [['comments', com], ['evidence', ev], ['counts', cnt]]) if (v) { o[`${k}/${bid}/${t.id}`] = v; o[`${k}/${t.bid}/${t.id}`] = null; }
    for (const a in hist) if (!old[a]) o[`activity/${bid}/${a}`] = { ...hist[a], from: t.bid };
    act(o, nt, 'mueve', `movió la tarea de ${S.boards[t.bid].name} (${code(t)}) a ${S.boards[bid].name}`);
    tell(o, nt, people(t), `movió a ${S.boards[bid].name}`); join(o, bid, Object.keys(t.assignees || {}));
    if (!(await write(o))) return false;
    toast(`Movida a ${S.boards[bid].name}`); await finishMove({ ...nt, from: t.bid }); return true;
  } catch (e) { toast('No se pudo mover: ' + e.message, true); return false; }
}
// Los archivos se trasladan de a uno: cada copia y su borrado del origen van juntos, así no se pierde nada si se corta la señal.
const moving = new Set();
export async function finishMove(t) {
  if (moving.has(t.id)) return; moving.add(t.id);
  try {
    for (const id of Object.keys((await db.get(`evidence/${t.bid}/${t.id}`)) || {})) { const src = `files/${t.from}/${t.id}/${id}`, d = await db.get(src); if (d) await db.update({ [`files/${t.bid}/${t.id}/${id}`]: d, [src]: null }); }
    await db.update({ [P(t) + '/from']: null });
  } catch (e) { toast('Faltan archivos por mover. Se retomará al volver a abrir la app.', true); } finally { moving.delete(t.id); }
}

export async function saveBoard(b, f) {
  const id = b?.id || db.key(), o = {}, m = Object.fromEntries(f.members.map((u) => [u, true])); if (!b) m[S.me.id] = true;
  o['boards/' + id] = { name: f.name, code: f.code, color: f.color, archived: f.archived || null, createdBy: b?.createdBy || S.me.id, createdAt: b?.createdAt || NOW, members: m };
  Object.keys(m).forEach((u) => { if (!b?.members?.[u]) o[`userBoards/${u}/${id}`] = true; }); Object.keys(b?.members || {}).forEach((u) => { if (!m[u]) o[`userBoards/${u}/${id}`] = null; });
  return (await write(o)) && id;
}
export const archivedBoards = () => Object.values(S.boards).filter((b) => b.archived).sort((a, b) => a.name.localeCompare(b.name));
export const restoreBoard = (b) => write({ [`boards/${b.id}/archived`]: null });
export async function deleteBoard(b) {
  if (S.me.role !== 'admin') return false;
  if (Object.values(S.tasks).some((l) => Object.values(l).some((t) => t.from === b.id || (t.bid === b.id && t.from)))) { toast('Aún se están moviendo archivos de una tarea de este tablero. Espera un momento.', true); return false; }
  const o = { ['boards/' + b.id]: null }; for (const k of ['tasks', 'comments', 'evidence', 'files', 'counts', 'activity', 'seq']) o[`${k}/${b.id}`] = null;
  Object.keys(b.members || {}).forEach((u) => { o[`userBoards/${u}/${b.id}`] = null; });
  return write(o);
}
export const setUser = (id, f) => write(Object.fromEntries(Object.entries(f).map(([k, v]) => [`users/${id}/${k}`, v])));
export async function addUser(name, email, role) {
  const pw = 'Cua-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
  const uid = await db.createUser(email, pw); await db.update({ ['users/' + uid]: { name, email, role, status: 'activo', createdAt: NOW } }); return pw;
}
export const readNotif = (ids) => write(Object.fromEntries(ids.map((i) => [`notif/${S.me.id}/${i}/read`, true])));

// ---------- Formatos ----------
export const fmtDate = (s) => new Date(s + 'T12:00').toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
export const fmtTime = (n) => new Date(n).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const ago = (n) => { const m = Math.max(0, (Date.now() - n) / 6e4); return m < 1 ? 'recién' : m < 60 ? `hace ${m | 0} min` : m < 1440 ? `hace ${m / 60 | 0} h` : `hace ${m / 1440 | 0} d`; };
export const dur = (ms) => { const h = ms / 36e5; return h < 1 ? Math.round(h * 60) + ' min' : h < 24 ? Math.round(h) + ' h' : (h / 24).toFixed(h < 240 ? 1 : 0).replace('.', ',').replace(',0', '') + ' d'; };
export const dueText = (t) => { if (!t.due) return ''; const d = Math.round((new Date(t.due + 'T12:00') - new Date(today() + 'T12:00')) / 864e5); if (t.status === 'hecha') return fmtDate(t.due); return d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : d < 0 ? `Venció hace ${-d} d` : fmtDate(t.due); };
export function save(name, data, type) { const u = data.startsWith('data:') ? data : URL.createObjectURL(new Blob([data], { type })); const a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); }
export function exportCSV(list, name) {
  const q = (v) => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }, d = (n) => n ? new Date(n).toLocaleString('es-CL') : '';
  const rows = [['Código', 'Tablero', 'Tarea', 'Estado', 'Prioridad', 'Responsables', 'Vence', 'Atrasada', 'Detenida', 'Avance checklist', 'Evidencias', 'Creada', 'Terminada']];
  list.forEach((t) => { const c = Object.values(t.checklist || {}); rows.push([code(t), S.boards[t.bid]?.name, t.title, SL[t.status], PL[t.priority], Object.keys(t.assignees || {}).map(nameOf).join(', '), t.due || '', isLate(t) ? 'Sí' : 'No', t.blocked?.reason || '', c.length ? Math.round(c.filter((x) => x.done).length / c.length * 100) + '%' : '', evs(t), d(t.createdAt), d(t.doneAt)]); });
  save(name + '.csv', '\ufeff' + rows.map((r) => r.map(q).join(';')).join('\r\n'), 'text/csv');
}
