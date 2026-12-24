// Ataques e intentos no permitidos contra database.rules.json.
import targaryen from 'targaryen'; import { readFileSync } from 'node:fs';
const R = JSON.parse(readFileSync(new URL('../database.rules.json', import.meta.url)));
const u = (role, status = 'activo') => ({ name: 'N', email: role + '@x.cl', role, status });
const t = (o) => ({ title: 'T', status: 'curso', needEvidence: true, needReview: true, createdBy: 'sup', assignees: { mie: true }, ...o });
const base = { meta: { owner: 'adm' }, users: { adm: u('admin'), sup: u('supervisor'), mie: u('miembro'), otro: u('miembro'), lec: u('lector'), aje: u('miembro'), sup2: u('supervisor'), pen: u('miembro', 'pendiente'), blo: u('miembro', 'bloqueado') },
  boards: { b: { name: 'B', code: 'B', members: { sup: true, mie: true, otro: true, lec: true, blo: true, pen: true } } },
  tasks: { b: { a: t({}), con: t({ status: 'revision' }), hecha: t({ status: 'hecha' }), libre: t({ needReview: false, needEvidence: false }) } },
  evidence: { b: { con: { e: { by: 'mie', name: 'x' } }, hecha: { e: { by: 'mie', name: 'x' } }, a2: { e: { by: 'mie' } } } }, files: { b: { con: { e: 'data:x' } } }, comments: { b: { a: { c: { uid: 'mie', text: 'x', at: 1 } } } }, activity: { b: { z: { uid: 'mie', at: 1, tid: 'a' } } }, notif: { mie: { n: { text: 'x', by: 'sup' } } } };
let bad = 0, n = 0; const db = (id) => targaryen.database(R, base, 1000).as(id && { uid: id, token: { email: (base.users[id]?.role || id) + '@x.cl' } }).with({ now: 1000 });
const chk = (l, got, want) => { n++; if (got !== want) { bad++; console.log('FALLA:', l, 'permitido=', got); } };
const rd = (id, p, w) => chk(`${id} lee ${p}`, db(id).read(p).allowed, w), up = (id, o, w, l) => chk(`${id} ${l || JSON.stringify(o)}`, db(id).update('/', o, 1000).allowed, w);
for (const [id, w] of [[null, 0], ['pen', 0], ['blo', 0], ['aje', 0], ['sup2', 0], ['lec', 1], ['mie', 1], ['sup', 1], ['adm', 1]]) for (const p of ['tasks/b', 'evidence/b/con', 'files/b/con/e', 'comments/b/a', 'activity/b', 'boards/b']) rd(id, p, !!w);
rd('mie', 'boards', false); rd('adm', 'boards', true); rd('pen', 'users', false); rd('pen', 'users/pen', true); rd('mie', 'users', true); rd('sup', 'notif/mie', false); rd(null, 'users', false); rd('adm', '/', false);
// Altas y perfiles
up('nue', { 'users/nue': { ...u('admin'), email: 'nue@x.cl' } }, false, 'se registra como admin'); up('nue', { 'users/nue': { ...u('miembro', 'activo'), email: 'nue@x.cl' } }, false, 'se registra ya activo');
up('nue', { 'users/nue': { ...u('miembro', 'pendiente'), email: 'nue@x.cl' } }, true, 'pide acceso'); up('nue', { 'users/nue': { ...u('miembro', 'pendiente'), email: 'jefe@x.cl' } }, false, 'se registra con correo ajeno');
up('nue', { 'meta/owner': 'nue', 'users/nue': { ...u('admin'), email: 'nue@x.cl' } }, false, 'toma el sistema'); up('mie', { 'users/mie/role': 'admin' }, false); up('sup', { 'users/sup/role': 'admin' }, false); up('pen', { 'users/pen/status': 'activo' }, false); up('blo', { 'users/blo/status': 'activo' }, false); up('mie', { 'users/mie/name': 'Otro' }, true); up('mie', { 'users/otro/name': 'X' }, false); up('adm', { 'users/pen/status': 'activo' }, true); up('adm', { 'users/pen/role': 'dios' }, false);
// Tableros
up('mie', { 'boards/n': { name: 'N', code: 'N', members: { mie: true } }, 'userBoards/mie/n': true }, false); up('sup', { 'boards/n': { name: 'N', code: 'N', members: { sup: true, mie: true } }, 'userBoards/sup/n': true, 'userBoards/mie/n': true }, true); up('sup2', { 'boards/b/members/sup2': true }, false); up('aje', { 'boards/b/members/aje': true }, false); up('mie', { 'userBoards/mie/b': true }, false);
// Asignar a alguien de fuera del tablero lo incorpora en la misma operación
const suma = (by) => ({ 'tasks/b/n': t({ status: 'pendiente', createdBy: by, assignees: { aje: true } }), 'boards/b/members/aje': true, 'userBoards/aje/b': true, 'notif/aje/n': { by, text: 'x' } });
up('adm', suma('adm'), true); up('sup', suma('sup'), true); up('sup2', suma('sup2'), false); up('mie', suma('mie'), false);
// Tareas
const s = (k, v) => ({ [`tasks/b/${k}/status`]: v });
up('mie', s('a', 'revision'), true); up('mie', s('a', 'hecha'), false); up('mie', s('con', 'hecha'), false); up('sup', s('con', 'hecha'), true); up('sup', s('a', 'hecha'), false); up('adm', s('a', 'hecha'), false); up('mie', s('libre', 'hecha'), true); up('mie', s('hecha', 'curso'), false); up('sup', s('hecha', 'curso'), true); up('sup', s('a', 'cualquiera'), false);
up('mie', { 'tasks/b/a/needReview': false }, false); up('mie', { 'tasks/b/a/needEvidence': false }, false); up('mie', { 'tasks/b/a/needReview': null }, false); up('mie', { 'tasks/b/a/createdBy': 'mie' }, false); up('sup', { 'tasks/b/a/createdBy': 'mie' }, false); up('otro', s('a', 'revision'), false); up('otro', { 'tasks/b/a/assignees/otro': true }, false); up('lec', s('a', 'revision'), false); up('blo', s('a', 'revision'), false); up('aje', s('a', 'revision'), false); up('mie', { 'tasks/b/a': null }, false); up('sup', { 'tasks/b/a': null, 'comments/b/a': null, 'evidence/b/a': null, 'files/b/a': null, 'counts/b/a': null }, true);
up('mie', { 'tasks/b/n': t({ status: 'pendiente', createdBy: 'mie' }) }, true); up('mie', { 'tasks/b/n': t({ status: 'hecha', createdBy: 'mie' }) }, false); up('mie', { 'tasks/b/n': t({ status: 'pendiente', createdBy: 'sup' }) }, false); up('lec', { 'tasks/b/n': t({ status: 'pendiente', createdBy: 'lec' }) }, false);
// Mover a otro tablero: solo administrador, sin alterar autor, estado ni historial
base.boards.d = { name: 'D', code: 'D', members: { sup: true, mie: true } };
const mv = (o = {}, x = {}) => ({ 'tasks/b/con': null, 'tasks/d/con': t({ status: 'revision', from: 'b', ...o }), 'comments/d/con': { c: { uid: 'mie', text: 'x' } }, 'evidence/d/con': { e: { by: 'mie', name: 'x' } }, 'evidence/b/con': null, ...x });
up('adm', mv(), true, 'mueve'); up('sup', mv(), false, 'mueve'); up('mie', mv(), false, 'mueve'); up('adm', mv({ createdBy: 'adm' }), false, 'mueve cambiando autor'); up('adm', mv({ status: 'hecha' }), false, 'mueve cambiando estado');
{ const c = mv(); delete c['tasks/b/con']; up('adm', c, false, 'duplica en vez de mover'); }
up('adm', { 'tasks/zzz/con': t({ status: 'revision', from: 'b' }), 'tasks/b/con': null }, false, 'mueve a tablero inexistente');
base.activity.b.h = { uid: 'mie', at: 7, tid: 'con', text: 'x', type: 'estado' };
up('adm', { 'activity/d/h': { ...base.activity.b.h, from: 'b' } }, true, 'copia historial'); up('adm', { 'activity/d/h': { ...base.activity.b.h, text: 'falso', from: 'b' } }, false, 'falsea historial'); up('sup', { 'activity/d/h': { ...base.activity.b.h, from: 'b' } }, false, 'copia historial');
up('adm', { 'files/d/con/e': 'data:x', 'files/b/con/e': null }, false, 'copia archivo sin mover');
base.tasks.d = { con: t({ status: 'revision', from: 'b' }) }; const guarda = base.tasks.b.con; delete base.tasks.b.con; base.files.b.con.e2 = 'data:y'; up('adm', { 'files/d/con/e': 'data:x', 'files/b/con/e': null }, true, 'traslada archivo'); up('mie', { 'files/d/con/e': 'data:x' }, false, 'traslada archivo'); up('adm', { 'tasks/d/con/from': null }, true, 'termina traslado'); up('sup', { 'files/b/con/e': null }, false, 'borra un archivo suelto');
base.tasks.b.con = guarda; up('adm', { 'files/b/con/e': null }, false, 'borra archivo ajeno de tarea vigente');
// Eliminar un tablero: solo administrador y solo completo
const bt = (x = {}) => ({ ...Object.fromEntries(['boards', 'tasks', 'comments', 'evidence', 'files', 'counts', 'activity', 'seq'].map((k) => [k + '/b', null])), 'userBoards/mie/b': null, ...x });
up('adm', bt(), true, 'elimina tablero'); for (const u of ['sup', 'sup2', 'mie', 'lec', 'blo', 'pen']) up(u, bt(), false, 'elimina tablero');
for (const k of ['activity', 'tasks', 'files', 'evidence', 'comments', 'seq', 'counts']) up('adm', { [k + '/b']: null }, false, 'vacía solo ' + k);
up('sup', { 'boards/b': null }, false);
// Evidencias, comentarios, historial y avisos
const ev = (id, k, by = id) => ({ [`evidence/b/${k}/q`]: { by, name: 'f' }, [`files/b/${k}/q`]: 'data:' });
up('mie', ev('mie', 'a'), true); up('otro', ev('otro', 'a'), false); up('mie', ev('mie', 'a', 'sup'), false); up('mie', ev('mie', 'hecha'), false); up('lec', ev('lec', 'a'), false); up('mie', { 'files/b/a/q': 'data:' }, false); up('mie', { 'evidence/b/con/e': null, 'files/b/con/e': null }, true); up('mie', { 'evidence/b/hecha/e': null }, false); up('otro', { 'evidence/b/con/e': null }, false); up('mie', { 'files/b/con/e': 'data:cambiado' }, false); up('mie', { 'files/b/a/q': 'x'.repeat(1e7 + 1), 'evidence/b/a/q': { by: 'mie', name: 'f' } }, false, 'archivo gigante');
up('otro', { 'comments/b/a/n': { uid: 'otro', text: 'hola' } }, true); up('otro', { 'comments/b/a/n': { uid: 'mie', text: 'hola' } }, false); up('lec', { 'comments/b/a/n': { uid: 'lec', text: 'hola' } }, false); up('otro', { 'comments/b/a/c': null }, false); up('mie', { 'comments/b/a/c': null }, true);
up('mie', { 'activity/b/n': { uid: 'mie', at: 1000, tid: 'a' } }, true); up('mie', { 'activity/b/n': { uid: 'mie', at: 5, tid: 'a' } }, false); up('mie', { 'activity/b/n': { uid: 'sup', at: 1000 } }, false); up('adm', { 'activity/b/z': null }, false); up('sup', { 'activity/b/z/text': 'x' }, false);
up('mie', { 'notif/sup/n': { by: 'mie', text: 'x' } }, true); up('mie', { 'notif/sup/n': { by: 'adm', text: 'x' } }, false); up('pen', { 'notif/adm/n': { by: 'pen', text: 'x' } }, false);
console.log(bad ? `${bad} de ${n} fallaron` : `${n} pruebas de permisos correctas`); process.exit(bad ? 1 : 0);
