import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { db, authMessage } from './backend.js';
import * as X from './store.js';
import logo from './logo.png';
import { Icon, Avatar, Card, Modal, Field, Seg, People, Empty } from './ui.jsx';
import { NewTask, TaskPanel, MoveTask } from './task.jsx';
const { S, SL, PL, RL, STATUS } = X;
const Mark = () => <img class="logo" src={logo} alt="CPF Ingeniería Ltda" />;

function Login() {
  const [m, sm] = useState('in'), [f, sf] = useState({ name: '', email: '', pw: '' }), [err, se] = useState(''), [ok, so] = useState(''), [busy, b] = useState(false);
  const up = (k) => (e) => sf({ ...f, [k]: e.target.value });
  const go = async (e) => { e.preventDefault(); se(''); so(''); b(true); try { const em = f.email.trim(); if (m === 'in') await db.signIn(em, f.pw); else if (m === 'up') await X.register(f.name.trim(), em, f.pw); else { await db.reset(em); so('Si el correo tiene cuenta, llegará un enlace para crear una contraseña nueva. Revisa también el correo no deseado.'); } } catch (x) { se(authMessage(x)); } b(false); };
  return <div class="login"><div class="lbox"><div class="brand"><Mark /><h1>@NDTCPF</h1></div>
    {db.demo ? <><p>Modo demostración. Entra con cualquier persona para ver la app con sus permisos.</p><div class="demo">{db.users.map((u) => { const x = DEMO[u]; return <button class="btn" onClick={() => db.signIn(u)}><b>{x[0]}</b><span class="muted">{x[1]}</span></button>; })}</div></>
      : <form onSubmit={go}><h2>{m === 'in' ? 'Iniciar sesión' : m === 'up' ? 'Crear cuenta' : 'Recuperar contraseña'}</h2>
        {m === 'up' && <Field l="Nombre y apellido"><input required maxLength={80} autocomplete="name" value={f.name} onInput={up('name')} /></Field>}
        <Field l="Correo"><input type="email" required autocomplete="email" value={f.email} onInput={up('email')} /></Field>
        {m !== 'reset' && <Field l="Contraseña" hint={m === 'up' ? 'Mínimo 6 caracteres.' : ''}><input type="password" required minLength={6} autocomplete={m === 'up' ? 'new-password' : 'current-password'} value={f.pw} onInput={up('pw')} /></Field>}
        {err && <p class="err" role="alert">{err}</p>}{ok && <p role="status">{ok}</p>}
        <button class="btn pri full" disabled={busy}>{busy ? 'Un momento…' : m === 'in' ? 'Entrar' : m === 'up' ? 'Crear cuenta' : 'Enviar enlace'}</button>
        <div class="row wrap links">{m !== 'in' && <button type="button" class="lk" onClick={() => sm('in')}>Ya tengo cuenta</button>}{m === 'in' && <><button type="button" class="lk" onClick={() => sm('up')}>Crear cuenta</button><button type="button" class="lk" onClick={() => sm('reset')}>Olvidé mi contraseña</button></>}</div></form>}
  </div></div>;
}
const DEMO = { ana: ['Ana Rivas', 'Administradora'], luis: ['Luis Tapia', 'Supervisor'], carla: ['Carla Muñoz', 'Miembro'], diego: ['Diego Soto', 'Miembro'], visita: ['Visita cliente', 'Solo lectura'] };

function Waiting() {
  const [n, s] = useState('');
  return <div class="login"><div class="lbox"><div class="brand"><Mark /><h1>@NDTCPF</h1></div>
    {!S.me ? <form onSubmit={(e) => { e.preventDefault(); n.trim() && X.requestAccess(n.trim()); }}><p>Tu cuenta existe, pero falta tu nombre.</p><Field l="Nombre y apellido"><input required value={n} onInput={(e) => s(e.target.value)} /></Field><button class="btn pri full">Continuar</button></form>
      : S.me.status === 'pendiente' ? <><h2>Tu cuenta espera aprobación</h2><p>Avísale al administrador. Cuando te apruebe, esta pantalla se abrirá sola.</p></> : <><h2>Tu acceso está bloqueado</h2><p>Habla con el administrador para recuperarlo.</p></>}
    <button class="lk" onClick={() => db.signOut()}>Cerrar sesión</button></div></div>;
}

const Group = ({ t, l, open, tone }) => l.length > 0 && <section class="grp"><h2 class={tone}>{t} <span>{l.length}</span></h2><div class="cards">{l.map((x) => <Card t={x} open={open} showBoard showStatus key={x.id} />)}</div></section>;
function Mine({ open, add }) {
  const all = X.allTasks(), me = S.me.id, now = X.today(), wk = X.ymd(Date.now() + 7 * 864e5);
  const mine = all.filter((t) => t.assignees?.[me] && t.status !== 'hecha').sort(X.byDue), act = mine.filter((t) => t.status !== 'revision');
  const rev = X.isBoss() ? all.filter((t) => t.status === 'revision').sort(X.byDue) : [];
  const stop = X.isBoss() ? all.filter((t) => t.blocked && t.status !== 'hecha' && !t.assignees?.[me]) : [];
  const un = X.isBoss() ? all.filter((t) => !t.assignees && t.status !== 'hecha') : [];
  return <><Head t="Mi trabajo" />
    <div class="page"><Group t="Por aprobar" l={rev} open={open} /><Group t="Atrasadas" tone="red" l={act.filter(X.isLate)} open={open} /><Group t="Para hoy" l={act.filter((t) => t.due === now)} open={open} /><Group t="Próximos 7 días" l={act.filter((t) => t.due > now && t.due <= wk)} open={open} /><Group t="Más adelante" l={act.filter((t) => !t.due || t.due > wk)} open={open} /><Group t="Mis tareas en revisión" l={mine.filter((t) => t.status === 'revision' && !X.isBoss())} open={open} /><Group t="Detenidas del equipo" l={stop} open={open} /><Group t="Sin responsable" l={un} open={open} />
      {!mine.length && !rev.length && !stop.length && !un.length && <Empty t="No tienes tareas pendientes">{X.boardList().length ? 'Cuando te asignen una, aparecerá aquí y en la campana.' : X.isBoss() ? 'Crea un tablero en el menú y suma a tu equipo para empezar.' : 'Todavía no estás en ningún tablero. Pide a un supervisor que te agregue.'}</Empty>}</div></>;
}
const Head = ({ t, children }) => <div class="head"><h1>{t}</h1>{children}</div>;

function Board({ b, open, add, edit }) {
  const [mode, sm] = useState('board'), [by, sb] = useState('estado'), [who, sw] = useState(''), [only, so] = useState(''), [all, sa] = useState(false), [over, sv] = useState(null);
  const ts = Object.values(S.tasks[b.id] || {}).filter((t) => (!who || (who === '-' ? !t.assignees : t.assignees?.[who])) && (!only || (only === 'late' ? X.isLate(t) : only === 'stop' ? t.blocked : t.priority === 'alta')));
  const done = (l) => l.sort((a, c) => (c.doneAt || 0) - (a.doneAt || 0));
  const cols = by === 'estado' ? STATUS.map((s) => ({ k: s, l: SL[s], c: 's-' + s, t: s === 'hecha' ? done(ts.filter((t) => t.status === s)) : ts.filter((t) => t.status === s).sort(X.byDue) }))
    : [...X.assignable(b.id).map((u) => ({ k: u, l: X.nameOf(u), u, t: ts.filter((t) => t.assignees?.[u] && t.status !== 'hecha').sort(X.byDue) })), { k: '-', l: 'Sin responsable', t: ts.filter((t) => !t.assignees && t.status !== 'hecha').sort(X.byDue) }];
  const drop = (k) => (e) => { e.preventDefault(); sv(null); const [bid, id] = e.dataTransfer.getData('text').split('/'), t = S.tasks[bid]?.[id]; if (!t) return; if (by === 'estado') X.setStatus(t, k); else if (!X.canEdit(t)) X.toast('Solo la reasignan sus responsables o un supervisor.', true); else X.setAssignees(t, k === '-' ? [] : [k]); };
  const nd = ts.filter((t) => t.status === 'hecha').length;
  return <><Head t={b.name}><span class="muted">{ts.length ? `${nd} de ${ts.length} terminadas` : ''}</span><span class="grow" />{X.isBoss() && <button class="ib" aria-label="Editar tablero" title="Editar tablero" onClick={() => edit(b)}><Icon n="gear" /></button>}</Head>
    <div class="tools"><Seg label="Vista" v={mode} set={sm} o={[['board', 'Tablero'], ['list', 'Lista']]} />{mode === 'board' && <Seg label="Agrupar" v={by} set={sb} o={[['estado', 'Por estado'], ['persona', 'Por persona']]} />}
      <select aria-label="Filtrar por persona" value={who} onChange={(e) => sw(e.target.value)}><option value="">Todas las personas</option>{X.assignable(b.id).map((u) => <option value={u}>{X.nameOf(u)}</option>)}<option value="-">Sin responsable</option></select>
      <select aria-label="Filtrar tareas" value={only} onChange={(e) => so(e.target.value)}><option value="">Todas las tareas</option><option value="late">Atrasadas</option><option value="stop">Detenidas</option><option value="alta">Prioridad alta</option></select>
      <button class="btn" onClick={() => X.exportCSV(ts, b.name)}><Icon n="down" />Excel (CSV)</button></div>
    {mode === 'list' ? <div class="page"><Table l={ts.sort((a, c) => STATUS.indexOf(a.status) - STATUS.indexOf(c.status) || X.byDue(a, c))} open={open} /></div>
      : <div class="cols">{cols.map((c) => { const cut = c.k === 'hecha' && !all && c.t.length > 15; return <section class={'col' + (over === c.k ? ' over' : '')} key={c.k} aria-label={c.l} onDragOver={(e) => { e.preventDefault(); over !== c.k && sv(c.k); }} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && sv(null)} onDrop={drop(c.k)}>
        <h2 class={c.c}>{c.u && <Avatar u={c.u} s={24} />}{c.l}<span>{c.t.length}</span></h2><div class="cl">{(cut ? c.t.slice(0, 15) : c.t).map((t) => <Card t={t} open={open} drag={X.canEdit(t)} showStatus={by === 'persona'} key={t.id} />)}
          {!c.t.length && <p class="muted small nil">{c.k === 'revision' ? 'Nada por revisar.' : 'Sin tareas.'}</p>}{cut && <button class="lk" onClick={() => sa(true)}>Ver las {c.t.length}</button>}</div></section>; })}</div>}</>;
}
const Table = ({ l, open }) => l.length ? <div class="tw"><table class="tb"><thead><tr><th>Código</th><th>Tarea</th><th>Estado</th><th>Responsables</th><th>Vence</th><th>Evidencias</th></tr></thead><tbody>{l.map((t) => <tr key={t.id} onClick={() => open(t)}><td class="muted">{X.code(t)}</td><td><button class="lk tt">{t.title}</button>{t.blocked && <span class="stopmsg"><Icon n="stop" s={14} />{t.blocked.reason}</span>}</td><td><span class="st"><i class={'dot s-' + t.status} />{SL[t.status]}</span></td><td>{Object.keys(t.assignees || {}).map(X.nameOf).join(', ') || <span class="muted">Sin asignar</span>}</td><td class={X.isLate(t) ? 'red' : ''}>{X.dueText(t)}</td><td>{X.evs(t) || (t.needEvidence ? <span class="need">Falta</span> : '')}</td></tr>)}</tbody></table></div> : <Empty t="No hay tareas con estos filtros">Cambia los filtros o crea una tarea.</Empty>;

function Calendar({ open, add }) {
  const [m, sm] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); }), [me, sme] = useState('all');
  const s = new Date(m); s.setDate(1 - (m.getDay() + 6) % 7); const last = new Date(m.getFullYear(), m.getMonth() + 1, 0), n = Math.ceil(((m.getDay() + 6) % 7 + last.getDate()) / 7) * 7;
  const days = Array.from({ length: n }, (_, i) => { const d = new Date(s); d.setDate(s.getDate() + i); return d; }), by = {};
  X.allTasks().filter((t) => t.due && (me === 'all' || t.assignees?.[S.me.id])).sort(X.byDue).forEach((t) => (by[t.due] ||= []).push(t));
  const mv = (d) => sm(new Date(m.getFullYear(), m.getMonth() + d, 1)), name = m.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
  const drop = (k) => (e) => { e.preventDefault(); const [b, id] = e.dataTransfer.getData('text').split('/'), t = S.tasks[b]?.[id]; if (!t || t.due === k) return; X.canEdit(t) ? X.patch(t, { due: k }, 'cambió la fecha límite al ' + X.fmtDate(k)) : X.toast('Tu perfil no permite cambiar esta fecha.', true); };
  return <><Head t={name[0].toUpperCase() + name.slice(1)}><button class="ib" aria-label="Mes anterior" onClick={() => mv(-1)}><Icon n="left" /></button><button class="ib" aria-label="Mes siguiente" onClick={() => mv(1)}><Icon n="right" /></button><span class="grow" /><Seg label="Tareas" v={me} set={sme} o={[['all', 'Todas'], ['me', 'Mías']]} /></Head>
    <div class="cal"><div class="dow">{['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => <span>{d}</span>)}</div><div class="days">{days.map((d) => { const k = X.ymd(d), l = by[k] || []; return <div key={k} class={'day' + (d.getMonth() !== m.getMonth() ? ' off' : '') + (k === X.today() ? ' now' : '') + (l.length ? ' has' : '')} onDragOver={(e) => e.preventDefault()} onDrop={drop(k)}><span class="dn">{X.canWork() && X.boardList().length ? <button aria-label={'Nueva tarea el ' + X.fmtDate(k)} title="Nueva tarea" onClick={() => add({ due: k })}>{d.getDate()}</button> : d.getDate()}<em>{d.toLocaleDateString('es-CL', { weekday: 'long' })}</em></span>{l.map((t) => <button class={'ev s-' + t.status + (X.isLate(t) ? ' late' : '')} draggable onDragStart={(e) => e.dataTransfer.setData('text', t.bid + '/' + t.id)} onClick={() => open(t)} title={t.title + ', ' + SL[t.status]}>{t.title}</button>)}</div>; })}</div></div></>;
}

function Stack({ l }) { return <div class="stack">{STATUS.map((s) => { const n = l.filter((t) => t.status === s).length; return n > 0 && <i class={'s-' + s} style={`flex:${n}`} title={`${SL[s]}: ${n}`}><b>{n}</b></i>; })}</div>; }
function Progress({ go }) {
  const all = X.allTasks(), since = Date.now() - 30 * 864e5, us = [...new Set(X.boardList().flatMap((b) => X.assignable(b.id)))];
  const rows = us.map((u) => { const l = all.filter((t) => t.assignees?.[u]), o = l.filter((t) => t.status !== 'hecha'), d = l.filter((t) => t.doneAt > since), dd = d.filter((t) => t.due), ok = dd.filter((t) => X.ymd(t.doneAt) <= t.due); return { u, o, late: o.filter(X.isLate).length, rev: o.filter((t) => t.status === 'revision').length, stop: o.filter((t) => t.blocked).length, d: d.length, ok: dd.length ? Math.round(ok.length / dd.length * 100) : null }; }).sort((a, b) => b.late - a.late || b.o.length - a.o.length);
  return <><Head t="Avance"><span class="grow" /><button class="btn" onClick={() => X.exportCSV(all, 'Tareas')}><Icon n="down" />Excel (CSV)</button></Head><div class="page">
    <section class="grp"><h2>Por tablero</h2><div class="legend">{STATUS.map((s) => <span><i class={'dot s-' + s} />{SL[s]}</span>)}</div>{X.boardList().map((b) => { const l = Object.values(S.tasks[b.id] || {}), late = l.filter(X.isLate).length; return <div class="brow"><button class="lk" onClick={() => go('b/' + b.id)}>{b.name}</button>{l.length ? <Stack l={l} /> : <span class="muted">Sin tareas</span>}<span class={late ? 'red' : 'muted'}>{late ? late + (late > 1 ? ' atrasadas' : ' atrasada') : 'Al día'}</span></div>; })}{!X.boardList().length && <p class="muted">Aún no hay tableros.</p>}</section>
    <section class="grp"><h2>Por persona</h2><div class="tw"><table class="tb num"><thead><tr><th>Persona</th><th>Abiertas</th><th>Atrasadas</th><th>Detenidas</th><th>En revisión</th><th>Terminadas en 30 días</th><th>Dentro de plazo</th></tr></thead><tbody>{rows.map((r) => <tr><td><span class="who"><Avatar u={r.u} s={26} />{X.nameOf(r.u)}</span></td><td>{r.o.length}</td><td class={r.late ? 'red' : ''}>{r.late}</td><td>{r.stop}</td><td>{r.rev}</td><td>{r.d}</td><td>{r.ok == null ? <span class="muted">Sin datos</span> : r.ok + '%'}</td></tr>)}</tbody></table></div></section></div></>;
}

function UsersPage() {
  const [add, sa] = useState(false), l = Object.entries(S.users).sort((a, b) => (b[1].status === 'pendiente') - (a[1].status === 'pendiente') || a[1].name.localeCompare(b[1].name)), n = l.filter(([, u]) => u.status === 'pendiente').length;
  const ok = async (id) => { if (await X.setUser(id, { status: 'activo' })) X.toast('Aprobado. Ahora agrégalo a un tablero.'); };
  return <><Head t="Usuarios"><span class="muted">{n ? `${n} por aprobar` : ''}</span><span class="grow" /><button class="btn pri" onClick={() => sa(true)}><Icon n="plus" />Usuario</button></Head><div class="page">
    <div class="tw"><table class="tb users"><thead><tr><th>Nombre</th><th>Correo</th><th>Perfil</th><th>Acceso</th></tr></thead><tbody>{l.map(([id, u]) => <tr key={id}><td><span class="who"><Avatar u={id} s={26} />{u.name}</span></td><td>{u.email}</td><td><select aria-label={'Perfil de ' + u.name} disabled={id === S.me.id} value={u.role} onChange={(e) => X.setUser(id, { role: e.target.value })}>{Object.entries(RL).map(([k, x]) => <option value={k}>{x}</option>)}</select></td><td>{id === S.me.id ? <span class="muted">Eres tú</span> : u.status === 'pendiente' ? <span class="row"><button class="btn good" onClick={() => ok(id)}>Aprobar</button><button class="btn" onClick={() => X.setUser(id, { status: 'bloqueado' })}>Rechazar</button></span> : <button class="btn" onClick={() => X.setUser(id, { status: u.status === 'activo' ? 'bloqueado' : 'activo' })}>{u.status === 'activo' ? 'Bloquear' : 'Desbloquear'}</button>}</td></tr>)}</tbody></table></div>
    <dl class="roles"><div><dt>Administrador</dt><dd>Ve todos los tableros y maneja los usuarios.</dd></div><div><dt>Supervisor</dt><dd>Crea tableros, asigna, aprueba y elimina tareas en los suyos.</dd></div><div><dt>Miembro</dt><dd>Crea tareas, avanza las propias y sube evidencias.</dd></div><div><dt>Solo lectura</dt><dd>Mira el avance de sus tableros sin cambiar nada.</dd></div></dl></div>{add && <AddUser close={() => sa(false)} />}</>;
}
function AddUser({ close }) {
  const [f, s] = useState({ name: '', email: '', role: 'miembro' }), [r, sr] = useState(null), [e, se] = useState(''), [b, sb] = useState(false);
  const go = async (ev) => { ev.preventDefault(); sb(true); se(''); try { sr(await X.addUser(f.name.trim(), f.email.trim().toLowerCase(), f.role)); } catch (x) { se(authMessage(x)); } sb(false); };
  return <Modal title="Nuevo usuario" close={close}>{r ? <div class="body"><p>La cuenta de {f.name} está lista. Entrégale estos datos; la contraseña no se volverá a mostrar.</p><pre class="cred">{f.email}{'\n'}{r}</pre><p class="muted">Puede cambiarla con «Olvidé mi contraseña». Falta agregarlo a un tablero.</p><footer><button class="btn" onClick={() => navigator.clipboard.writeText(f.email + '\n' + r).then(() => X.toast('Datos copiados'), () => X.toast('No se pudo copiar. Selecciona el texto.', true))}>Copiar datos</button><button class="btn pri" onClick={close}>Listo</button></footer></div>
    : <form class="body" onSubmit={go}><Field l="Nombre y apellido"><input autofocus required maxLength={80} value={f.name} onInput={(x) => s({ ...f, name: x.target.value })} /></Field><Field l="Correo"><input type="email" required value={f.email} onInput={(x) => s({ ...f, email: x.target.value })} /></Field><Field l="Perfil"><select value={f.role} onChange={(x) => s({ ...f, role: x.target.value })}>{Object.entries(RL).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>{e && <p class="err" role="alert">{e}</p>}<footer><button type="button" class="btn" onClick={close}>Cancelar</button><button class="btn pri" disabled={b}>Crear usuario</button></footer></form>}</Modal>;
}
const COL = ['#2f6fde', '#c2571a', '#1e8e5a', '#7a4fc9', '#0f8b9c', '#b0336b'];
function BoardForm({ b, close, go, del }) {
  const act = Object.keys(S.users).filter((u) => S.users[u].status === 'activo' && (b || u !== S.me.id));
  const [f, s] = useState({ name: b?.name || '', code: b?.code || '', color: b?.color || COL[X.boardList().length % 6], members: Object.keys(b?.members || {}), archived: false });
  const save = async (e) => { e?.preventDefault(); const id = await X.saveBoard(b, { ...f, name: f.name.trim(), code: (f.code.trim() || f.name.trim().slice(0, 3)).toUpperCase() }); if (id) { close(); X.toast(f.archived ? 'Tablero archivado' : b ? 'Tablero guardado' : 'Tablero creado'); go(f.archived ? 'mio' : 'b/' + id); } };
  return <Modal title={b ? 'Editar tablero' : 'Nuevo tablero'} close={close}><form class="body" onSubmit={save}><div class="two"><Field l="Nombre"><input autofocus required maxLength={60} value={f.name} onInput={(e) => s({ ...f, name: e.target.value })} /></Field><Field l="Código" hint="Encabeza el número de cada tarea."><input maxLength={5} value={f.code} placeholder={f.name.slice(0, 3).toUpperCase()} onInput={(e) => s({ ...f, code: e.target.value })} /></Field></div>
    <div class="f"><span>Color</span><div class="row">{COL.map((c, i) => <button type="button" class="sw" style={`background:${c}`} aria-label={'Color ' + (i + 1)} aria-pressed={f.color === c} onClick={() => s({ ...f, color: c })} />)}</div></div>
    <div class="f"><span>Quién participa</span><People ids={act} v={f.members} set={(members) => s({ ...f, members })} /><small class="muted">Solo ellos y los administradores ven este tablero.</small></div>
    {b && <label class="ck"><input type="checkbox" checked={f.archived} onChange={(e) => s({ ...f, archived: e.target.checked })} /><span>Archivar: se oculta del menú y conserva todo</span></label>}
    <footer>{b && S.me.role === 'admin' && <><button type="button" class="btn bad" onClick={() => { close(); del(b); }}><Icon n="trash" />Eliminar tablero</button><span class="grow" /></>}<button type="button" class="btn" onClick={close}>Cancelar</button><button class="btn pri">{b ? 'Guardar' : 'Crear tablero'}</button></footer></form></Modal>;
}

function DeleteBoard({ b, close, done }) {
  const l = Object.values(S.tasks[b.id] || {}), open = l.filter((t) => t.status !== 'hecha').length, ev = l.reduce((n, t) => n + X.evs(t), 0), [v, s] = useState(''), [busy, sb] = useState(false);
  const ok = v.trim().toLowerCase() === b.name.trim().toLowerCase();
  return <Modal title="Eliminar tablero" close={close}><form class="body" onSubmit={async (e) => { e.preventDefault(); if (!ok || busy) return; sb(true); if (await X.deleteBoard(b)) { X.toast('Tablero eliminado'); close(); done?.(); } else sb(false); }}>
    <p>Se eliminará <b>{b.name}</b> con {l.length === 1 ? 'su tarea' : `sus ${l.length} tareas`}{open > 0 && ` (${open} sin terminar)`}, {ev === 1 ? '1 evidencia' : `${ev} evidencias`}, los comentarios y el historial. <b>No se puede recuperar.</b></p>
    {l.length > 0 && <p class="muted">Si quieres conservar algo, mueve antes esas tareas a otro tablero o descarga la lista.</p>}
    {l.length > 0 && <div><button type="button" class="btn" onClick={() => X.exportCSV(l, b.name)}><Icon n="down" />Descargar lista (CSV)</button></div>}
    <Field l={`Para confirmar, escribe el nombre del tablero: ${b.name}`}><input autofocus autocomplete="off" value={v} onInput={(e) => s(e.target.value)} /></Field>
    <footer><button type="button" class="btn" onClick={close}>Cancelar</button><button class="btn bad" disabled={!ok || busy}><Icon n="trash" />{busy ? 'Eliminando…' : 'Eliminar tablero'}</button></footer></form></Modal>;
}
function Archived({ close, del }) {
  const l = X.archivedBoards();
  return <Modal title="Tableros archivados" close={close}><div class="body">{!l.length && <p class="muted">No hay tableros archivados.</p>}{l.map((b) => <div class="row wrap arch" key={b.id}><b>{b.name}</b><span class="muted small">{Object.keys(S.tasks[b.id] || {}).length} tareas</span><span class="grow" /><button class="btn" onClick={async () => { if (await X.restoreBoard(b)) X.toast('Tablero restaurado'); }}>Restaurar</button>{S.me.role === 'admin' && <button class="btn bad" onClick={() => del(b)}><Icon n="trash" />Eliminar</button>}</div>)}</div></Modal>;
}

function App() {
  X.useStore();
  const [r, sr] = useState(location.hash.slice(1) || 'mio'), [task, st] = useState(null), [add, sa] = useState(null), [bf, sb] = useState(null), [q, sq] = useState(''), [bell, sbell] = useState(false), [menu, sm] = useState(false), [mv, smv] = useState(null), [dl, sdl] = useState(null), [ar, sar] = useState(false);
  useEffect(() => { const h = () => { const x = location.hash.slice(1); if (x.startsWith('t/')) { const [, b, id] = x.split('/'); st([b, id]); sr('b/' + b); } else { st(null); sr(x || 'mio'); } sm(false); sbell(false); }; h(); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
  const go = (x) => { sq(''); if (location.hash.slice(1) === x) sr(x); location.hash = x; };
  const open = (t) => { st([t.bid, t.id]); sbell(false); };
  const close = () => { st(null); if (location.hash.startsWith('#t/')) history.replaceState(null, '', '#' + r); };
  if (!S.ready) return <div class="login"><p class="load">Conectando…</p></div>;
  if (!S.auth) return <Login />;
  if (!S.me || S.me.status !== 'activo') return <Waiting />;
  const bs = X.boardList(), cur = task && X.findTask(task[0], task[1]), nots = Object.entries(S.notif).sort((a, b) => b[1].at - a[1].at), unread = nots.filter(([, n]) => !n.read), pend = Object.values(S.users).filter((u) => u.status === 'pendiente').length;
  const nrm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), hit = q.trim() && X.allTasks().filter((t) => nrm([X.code(t), t.title, t.desc, ...Object.keys(t.assignees || {}).map(X.nameOf)].join(' ')).includes(nrm(q.trim())));
  const b = r.startsWith('b/') && S.boards[r.slice(2)];
  const nav = [['mio', 'inbox', 'Mi trabajo'], ['cal', 'cal', 'Calendario'], ['avance', 'chart', 'Avance'], ...(S.me.role === 'admin' ? [['usuarios', 'users', 'Usuarios']] : [])];
  const N = ([k, i, l]) => <a href={'#' + k} aria-current={r === k && !q ? 'page' : undefined} onClick={() => sq('')}><Icon n={i} />{l}{k === 'usuarios' && pend > 0 && <span class="bdg">{pend}</span>}</a>;
  const Boards = () => <div class="bl"><h2>Tableros</h2>{bs.map((x) => <a href={'#b/' + x.id} onDragOver={(e) => { if (S.me.role === 'admin') { e.preventDefault(); e.currentTarget.classList.add('drop'); } }} onDragLeave={(e) => e.currentTarget.classList.remove('drop')} onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('drop'); const [bid, id] = e.dataTransfer.getData('text').split('/'), t = S.tasks[bid]?.[id]; if (t && bid !== x.id && S.me.role === 'admin') smv({ t, bid: x.id }); }} aria-current={r === 'b/' + x.id && !q ? 'page' : undefined} onClick={() => sq('')}><i style={`background:${x.color}`} />{x.name}</a>)}{X.isBoss() && <button onClick={() => { sb({}); sm(false); }}><Icon n="plus" />Nuevo tablero</button>}{X.isBoss() && X.archivedBoards().length > 0 && <button onClick={() => { sar(true); sm(false); }}><Icon n="inbox" />Archivados ({X.archivedBoards().length})</button>}</div>;
  return <div class="app">
    <nav class="rail" aria-label="Principal"><div class="brand"><Mark /><span>@NDTCPF</span></div>{nav.map(N)}<Boards /><span class="grow" /><div class="me"><Avatar u={S.me.id} s={32} /><span><b>{S.me.name}</b><small>{RL[S.me.role]}</small></span><button class="ib" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={() => { location.hash = 'mio'; db.signOut(); }}><Icon n="out" /></button></div></nav>
    <div class="main"><div class="top"><label class="srch"><Icon n="search" /><input type="search" aria-label="Buscar tareas" placeholder="Buscar tarea, código o persona" value={q} onInput={(e) => sq(e.target.value)} /></label>{db.demo && <button class="lk small" onClick={() => { db.reset(); X.toast('Demostración reiniciada'); }}>Reiniciar demo</button>}<span class="grow" />
      {X.canWork() && bs.length > 0 && <button class="btn pri newt" onClick={() => sa(b ? { bid: b.id } : {})}><Icon n="plus" />Nueva tarea</button>}
      <div class="bw"><button class="ib" aria-expanded={bell} aria-label={`Avisos, ${unread.length} sin leer`} onClick={() => sbell(!bell)}><Icon n="bell" s={20} />{unread.length > 0 && <span class="bdg">{unread.length}</span>}</button>
        {bell && <div class="pop"><header><b>Avisos</b>{unread.length > 0 && <button class="lk small" onClick={() => X.readNotif(unread.map(([i]) => i))}>Marcar como leídos</button>}</header>{!nots.length && <p class="muted">No tienes avisos.</p>}{nots.slice(0, 30).map(([i, n]) => <button key={i} class={n.read ? '' : 'new'} onClick={() => { if (!n.read) X.readNotif([i]); if (n.users) go('usuarios'); else if (X.findTask(n.bid, n.tid)) open({ bid: n.bid, id: n.tid }); else X.toast('Esa tarea ya no está disponible.', true); sbell(false); }}><span>{n.text}</span><small class="muted">{X.ago(n.at)}</small></button>)}</div>}</div></div>
      {!S.online && <div class="offl" role="status">Sin conexión. Mantén la app abierta: los cambios se enviarán al volver la señal.</div>}
      <main>{hit ? <><Head t="Resultados"><span class="muted">{hit.length}</span></Head><div class="page"><Table l={hit.sort(X.byDue)} open={open} /></div></> : !S.loaded ? <p class="load">Cargando…</p> : r === 'cal' ? <Calendar open={open} add={sa} /> : r === 'avance' ? <Progress go={go} /> : r === 'usuarios' && S.me.role === 'admin' ? <UsersPage /> : b ? <Board key={b.id} b={b} open={open} add={sa} edit={sb} /> : r.startsWith('b/') ? <div class="page"><Empty t="No encontramos este tablero">Puede estar cargando, o no tienes acceso. Pide a un supervisor que te agregue.</Empty></div> : <Mine open={open} />}</main></div>
    <nav class="tabs" aria-label="Principal">{nav.slice(0, 1).map(N)}<button aria-expanded={menu} aria-current={b ? 'page' : undefined} onClick={() => sm(!menu)}><Icon n="board" />Tableros</button>{nav.slice(1, 3).map(N)}</nav>
    {menu && <Modal title="Tableros" close={() => sm(false)}><div class="body mm"><Boards />{S.me.role === 'admin' && <a class="btn" href="#usuarios"><Icon n="users" />Usuarios</a>}<button class="btn" onClick={() => db.signOut()}><Icon n="out" />Cerrar sesión de {S.me.name}</button></div></Modal>}
    {cur && <TaskPanel key={cur.id} t={cur} close={close} move={(t, bid) => smv({ t, bid })} />}{mv && <MoveTask t={mv.t} bid={mv.bid} close={() => smv(null)} />}{add && <NewTask preset={add} close={() => sa(null)} />}{bf && <BoardForm b={bf.id ? bf : null} close={() => sb(null)} go={go} del={sdl} />}{ar && <Archived close={() => sar(false)} del={sdl} />}{dl && <DeleteBoard b={dl} close={() => sdl(null)} done={() => { if (r === 'b/' + dl.id) go('mio'); }} />}
    <Toasts /></div>;
}
const Toasts = () => <div class="toasts" role="status">{S.toasts.map((t) => <div class={t.bad ? 'bad' : ''} key={t.id}>{t.text}</div>)}</div>;
X.start(); render(<App />, document.getElementById('app'));
if (!db.demo && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
