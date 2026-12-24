// Dos motores con la misma interfaz: Firebase (real) y local (demostración).
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail, connectAuthEmulator } from 'firebase/auth';
import { getDatabase, ref, onValue, get, update, push, runTransaction, query, orderByChild, equalTo, limitToLast, connectDatabaseEmulator } from 'firebase/database';
import { seed, DEMO_USERS } from './demo.js';

export const NOW = { '.sv': 'timestamp' };
export const inc = (n) => ({ '.sv': { increment: n } });

const AUTH_ERR = {
  'auth/invalid-credential': 'El correo o la contraseña no coinciden.', 'auth/wrong-password': 'El correo o la contraseña no coinciden.', 'auth/user-not-found': 'No hay una cuenta con ese correo.',
  'auth/email-already-in-use': 'Ese correo ya tiene una cuenta. Inicia sesión.', 'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.', 'auth/invalid-email': 'Revisa el correo: no tiene un formato válido.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos y vuelve a probar.', 'auth/network-request-failed': 'No hay conexión con el servidor. Revisa tu señal.',
  'auth/operation-not-allowed': 'Falta activar el acceso con correo y contraseña en Firebase (Authentication).', 'auth/configuration-not-found': 'Falta activar Authentication en Firebase.',
  'auth/user-disabled': 'Esta cuenta está deshabilitada.',
};
export const authMessage = (e) => AUTH_ERR[e?.code] || 'No se pudo completar: ' + (e?.message || 'error desconocido');

function firebaseBackend(cfg) {
  const app = initializeApp(cfg), auth = getAuth(app), db = getDatabase(app);
  const emu = cfg.emulator;
  if (emu) { connectAuthEmulator(auth, emu.auth, { disableWarnings: true }); connectDatabaseEmulator(db, 'localhost', emu.db); }
  return {
    demo: false, mail: cfg.mail || '', token: () => auth.currentUser.getIdToken(),
    onUser: (cb) => onAuthStateChanged(auth, (u) => cb(u && { uid: u.uid, email: u.email })),
    signIn: (e, p) => signInWithEmailAndPassword(auth, e, p),
    signUp: async (e, p) => (await createUserWithEmailAndPassword(auth, e, p)).user.uid,
    signOut: () => signOut(auth),
    reset: (e) => sendPasswordResetEmail(auth, e),
    // Se usa una segunda conexión para no cerrar la sesión del administrador.
    createUser: async (e, p) => {
      const b = initializeApp(cfg, 'alta-' + Date.now());
      try { const a = getAuth(b); if (emu) connectAuthEmulator(a, emu.auth, { disableWarnings: true }); const uid = (await createUserWithEmailAndPassword(a, e, p)).user.uid; await signOut(a); return uid; }
      finally { deleteApp(b); }
    },
    on: (path, cb, q, err) => {
      let r = ref(db, path);
      if (q?.by) r = query(r, orderByChild(q.by), equalTo(q.eq));
      if (q?.last) r = query(r, limitToLast(q.last));
      return onValue(r, (s) => cb(s.val()), (e) => err ? err(e) : console.warn(path, e.message));
    },
    get: async (path) => (await get(ref(db, path))).val(),
    update: (obj) => update(ref(db), obj),
    key: () => push(ref(db, 'k')).key,
    txn: async (path, fn) => (await runTransaction(ref(db, path), fn)).snapshot.val(),
    onOnline: (cb) => onValue(ref(db, '.info/connected'), (s) => cb(!!s.val())),
  };
}

function localBackend() {
  const K = 'cuadrilla-demo-1';
  let tree, uid = null; const subs = new Set(), userCbs = new Set();
  try { tree = JSON.parse(localStorage.getItem(K)); } catch {}
  if (!tree?.users) tree = seed();
  const parts = (p) => p.split('/').filter(Boolean);
  const at = (p) => parts(p).reduce((o, k) => (o == null ? null : o[k] ?? null), tree);
  const res = (v, old) => {
    if (v && typeof v === 'object') {
      if (v['.sv'] === 'timestamp') return Date.now();
      if (v['.sv']?.increment != null) return (old || 0) + v['.sv'].increment;
      const o = {}; for (const k in v) { const x = res(v[k], null); if (x != null) o[k] = x; } return Object.keys(o).length ? o : null;
    }
    return v;
  };
  const put = (p, v) => {
    const ks = parts(p), last = ks.pop(); let o = tree;
    for (const k of ks) o = o[k] && typeof o[k] === 'object' ? o[k] : (o[k] = {});
    const x = res(v, o[last]); if (x == null) delete o[last]; else o[last] = x;
  };
  const val = (s) => { let v = at(s.path); if (v && s.q?.by) { v = Object.fromEntries(Object.entries(v).filter(([, x]) => x[s.q.by] === s.q.eq)); } if (v && s.q?.last) v = Object.fromEntries(Object.entries(v).slice(-s.q.last)); return v ? structuredClone(v) : v; };
  const save = () => { try { localStorage.setItem(K, JSON.stringify(tree)); } catch {} };
  let n = 0;
  return {
    demo: true, users: DEMO_USERS,
    reset() { tree = seed(); save(); subs.forEach((s) => s.cb(val(s))); },
    onUser(cb) { userCbs.add(cb); setTimeout(() => cb(null)); },
    signIn: async (id) => { uid = id; userCbs.forEach((c) => c({ uid, email: tree.users[id].email })); },
    signOut: async () => { uid = null; userCbs.forEach((c) => c(null)); },
    createUser: async () => 'u' + Date.now(),
    on(path, cb, q) { const s = { path, cb, q }; subs.add(s); cb(val(s)); return () => subs.delete(s); },
    get: async (p) => { const v = at(p); return v && typeof v === 'object' ? structuredClone(v) : v; },
    async update(obj) {
      for (const p in obj) put(p, obj[p]);
      save();
      const ps = Object.keys(obj);
      [...subs].forEach((s) => { if (subs.has(s) && ps.some((p) => p.startsWith(s.path) || s.path.startsWith(p))) s.cb(val(s)); });
    },
    key: () => 'k' + Date.now().toString(36).padStart(9, '0') + (n++).toString(36).padStart(4, '0'),
    txn: async (p, fn) => { const v = fn(at(p)); put(p, v); save(); return v; },
    onOnline: (cb) => { cb(true); return () => {}; },
  };
}

const cfg = window.CUADRILLA_CONFIG || {};
export const db = cfg.apiKey && !new URLSearchParams(location.search).has('demo') ? firebaseBackend(cfg) : localBackend();
