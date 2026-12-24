import { useEffect, useRef, useState } from 'preact/hooks';
import { db } from './backend.js';
import * as X from './store.js';
import logo from './logo.png';
import { Icon, Avatar, Trace, Modal, Field, Seg, People } from './ui.jsx';
const { S, SL, PL, STATUS } = X;
const useOn = (path, q) => { const [v, s] = useState(null); useEffect(() => db.on(path, (x) => s(x || {}), q), [path]); return v; };
const link = (t) => location.origin + location.pathname + '#t/' + t.bid + '/' + t.id;

export function NewTask({ close, preset = {}, open }) {
  const bs = X.boardList(), pend = Object.values(S.users).filter((u) => u.status === 'pendiente').length;
  const [f, set] = useState({ bid: bs[0]?.id, title: '', desc: '', due: '', priority: 'media', who: [], check: '', needEvidence: true, needReview: true, repeat: '', ...preset }), [busy, b] = useState(false);
  const up = (k) => (e) => set({ ...f, [k]: e.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e });
  const go = async (e) => { e.preventDefault(); if (!f.title.trim() || busy) return; b(true);
    const items = f.check.split('\n').map((x) => x.trim()).filter(Boolean);
    const t = await X.createTask({ bid: f.bid, title: f.title.trim(), desc: f.desc.trim(), due: f.due || null, priority: f.priority, assignees: f.who.length ? Object.fromEntries(f.who.map((u) => [u, true])) : null, needEvidence: f.needEvidence, needReview: f.needReview, repeat: f.repeat || null, checklist: items.length ? Object.fromEntries(items.map((text, i) => ['c' + String(i).padStart(3, '0'), { text, done: false }])) : null });
    b(false); if (t) { X.toast('Tarea creada'); close(); } };
  return <Modal title="Nueva tarea" close={close}><form class="body" onSubmit={go}>
    <Field l="Qué hay que hacer"><input autofocus required maxLength={200} value={f.title} onInput={up('title')} /></Field>
    <div class="two"><Field l="Tablero"><select value={f.bid} onChange={(e) => set({ ...f, bid: e.target.value, who: f.who.filter((u) => X.candidates(e.target.value).includes(u)) })}>{bs.map((x) => <option value={x.id}>{x.name}</option>)}</select></Field><Field l="Fecha límite"><input type="date" value={f.due} onInput={up('due')} /></Field></div>
    <div class="f"><span>Responsables</span><People bid={f.bid} ids={X.candidates(f.bid)} v={f.who} set={up('who')} />{X.isBoss() && pend > 0 && <small class="muted">{pend === 1 ? 'Hay 1 persona' : `Hay ${pend} personas`} por aprobar en Usuarios.</small>}</div>
    <div class="two"><div class="f"><span>Prioridad</span><Seg label="Prioridad" v={f.priority} set={up('priority')} o={Object.entries(PL)} /></div>
      <Field l="Se repite"><select value={f.repeat} onChange={up('repeat')}><option value="">No</option>{Object.entries(X.REP).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field></div>
    <Field l="Instrucciones"><textarea rows={3} value={f.desc} onInput={up('desc')} /></Field>
    <Field l="Pasos" hint="Escribe un paso por línea."><textarea rows={3} value={f.check} onInput={up('check')} /></Field>
    <label class="ck"><input type="checkbox" checked={f.needEvidence} onChange={up('needEvidence')} /><span>Exigir evidencia para terminarla</span></label>
    <label class="ck"><input type="checkbox" checked={f.needReview} onChange={up('needReview')} /><span>La cierra un supervisor después de revisarla</span></label>
    <footer><button type="button" class="btn" onClick={close}>Cancelar</button><button class="btn pri" disabled={busy}>{busy ? 'Creando…' : 'Crear tarea'}</button></footer>
  </form></Modal>;
}

export function Ask({ title, label, action, close, done }) { const [v, s] = useState(''); return <Modal title={title} close={close}><form class="body" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { done(v.trim()); close(); } }}><Field l={label}><textarea autofocus rows={3} maxLength={300} value={v} onInput={(e) => s(e.target.value)} /></Field><footer><button type="button" class="btn" onClick={close}>Cancelar</button><button class="btn pri" disabled={!v.trim()}>{action}</button></footer></form></Modal>; }
export function Confirm({ title, text, action, close, done }) { return <Modal title={title} close={close}><div class="body"><p>{text}</p><footer><button class="btn" autofocus onClick={close}>Cancelar</button><button class="btn bad" onClick={() => { done(); close(); }}>{action}</button></footer></div></Modal>; }

function Viewer({ t, id, e, close }) {
  const [d, s] = useState(null), [err, se] = useState(false); useEffect(() => { X.getFile(t, id).then((x) => x ? s(x) : se(true), () => se(true)); }, [id]);
  const img = /^image\//.test(e.type);
  const pdf = () => { const [h, b] = d.split(','); const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); window.open(URL.createObjectURL(new Blob([u], { type: 'application/pdf' }))); };
  return <Modal title={e.name} close={close} wide><div class="body viewer">{err ? <p>No se pudo abrir el archivo. Revisa tu conexión e inténtalo otra vez.</p> : !d ? <p class="muted">Abriendo…</p> : img ? <img src={d} alt={e.name} /> : <p><Icon n="file" s={40} /></p>}
    <p class="small muted">Subido por {X.nameOf(e.by)}, {X.fmtTime(e.at)}. {(e.size / 1024).toFixed(0)} KB</p>
    <footer>{d && e.type === 'application/pdf' && <button class="btn" onClick={pdf}>Abrir PDF</button>}<button class="btn pri" disabled={!d} onClick={() => X.save(e.name, d)}><Icon n="down" />Descargar</button></footer></div></Modal>;
}

function Evidence({ t, can }) {
  const ev = useOn(`evidence/${t.bid}/${t.id}`), [busy, b] = useState(0), [view, v] = useState(null), [del, d] = useState(null), [over, o] = useState(false), cam = useRef(), file = useRef();
  const send = async (fs) => { fs = [...fs]; if (!fs.length) return; b(fs.length); let n = 0; for (const f of fs) { try { if (await X.upload(t, f)) n++; } catch { X.toast('No se pudo leer ' + f.name, true); } b((x) => x - 1); } b(0); if (n) X.toast(n === 1 ? 'Evidencia adjuntada' : n + ' evidencias adjuntadas'); };
  const add = can && t.status !== 'hecha', l = Object.entries(ev || {});
  useEffect(() => { if (!add) return; const p = (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); send(f); } }; document.addEventListener('paste', p); return () => document.removeEventListener('paste', p); }, [add, t.id, t.bid]);
  return <section class={'evz' + (over ? ' over' : '')} onDragOver={(e) => { if (add) { e.preventDefault(); o(true); } }} onDragLeave={() => o(false)} onDrop={(e) => { e.preventDefault(); o(false); if (add) send(e.dataTransfer.files); }}>
    <h3>Evidencias {l.length > 0 && <span class="muted">{l.length}</span>}</h3>
    {!l.length && <p class={t.needEvidence ? 'need' : 'muted'}>{t.needEvidence ? 'Esta tarea no se puede cerrar sin evidencia.' : 'Sin archivos adjuntos.'}</p>}
    <div class="grid">{l.map(([id, e]) => <figure key={id}><button class="th" onClick={() => v([id, e])} aria-label={'Ver ' + e.name}>{e.thumb ? <img src={e.thumb} alt="" /> : <Icon n="file" s={30} />}</button><figcaption><span class="ell" title={e.name}>{e.name}</span><span class="muted small">{X.nameOf(e.by).split(' ')[0]}, {X.fmtTime(e.at)}</span></figcaption>{X.canWork() && e.by === S.me.id && t.status !== 'hecha' && <button class="ib rm" aria-label={'Quitar ' + e.name} onClick={() => d([id, e])}><Icon n="x" s={14} /></button>}</figure>)}</div>
    {add && <div class="row wrap"><button class="btn" disabled={busy > 0} onClick={() => cam.current.click()}><Icon n="cam" />Tomar foto</button><button class="btn" disabled={busy > 0} onClick={() => file.current.click()}><Icon n="clip" />Adjuntar archivo</button>{busy > 0 ? <span class="muted">Subiendo {busy}…</span> : <span class="muted small desk">También puedes arrastrar o pegar.</span>}
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { send(e.target.files); e.target.value = ''; }} /><input ref={file} type="file" multiple hidden onChange={(e) => { send(e.target.files); e.target.value = ''; }} /></div>}
    {view && <Viewer t={t} id={view[0]} e={view[1]} close={() => v(null)} />}{del && <Confirm title="Quitar evidencia" text={`Se eliminará ${del[1].name}. No se puede recuperar.`} action="Quitar" close={() => d(null)} done={() => X.delEvidence(t, del[0], del[1].name)} />}
  </section>;
}

export function Report({ t, close }) {
  const [d, s] = useState(null);
  useEffect(() => { (async () => { const [ev, ac, co] = await Promise.all([db.get(`evidence/${t.bid}/${t.id}`), new Promise((r) => { let off; off = db.on('activity/' + t.bid, (v) => { r(v); setTimeout(() => off?.()); }, { by: 'tid', eq: t.id }); }), db.get(`comments/${t.bid}/${t.id}`)]);
    const l = []; for (const [id, e] of Object.entries(ev || {})) l.push({ ...e, data: /^image\//.test(e.type) ? await X.getFile(t, id) : null }); s({ l, a: Object.values(ac || {}).sort((a, b) => a.at - b.at), c: Object.values(co || {}) }); })().catch(() => { X.toast('No se pudo preparar el informe. Revisa tu conexión.', true); close(); }); }, []);
  const c = Object.values(t.checklist || {});
  return <Modal title="Informe de la tarea" close={close} wide><div class="body report">{!d ? <p class="muted">Preparando…</p> : <><div class="paper"><img class="logo" src={logo} alt="CPF Ingeniería Ltda" />
    <h1>{t.title}</h1><p>{X.code(t)}, tablero {S.boards[t.bid]?.name}</p>
    <table><tbody><tr><th>Estado</th><td>{SL[t.status]}</td><th>Fecha límite</th><td>{t.due ? X.fmtDate(t.due) : 'Sin fecha'}</td></tr><tr><th>Responsables</th><td>{Object.keys(t.assignees || {}).map(X.nameOf).join(', ') || 'Sin asignar'}</td><th>Terminada</th><td>{t.doneAt ? X.fmtTime(t.doneAt) : 'No'}</td></tr></tbody></table>
    {t.desc && <><h3>Instrucciones</h3><p class="pre">{t.desc}</p></>}
    {c.length > 0 && <><h3>Pasos</h3><ul>{c.map((x) => <li>{x.done ? 'Hecho' : 'Pendiente'}: {x.text}{x.by && ` (${X.nameOf(x.by)}, ${X.fmtTime(x.at)})`}</li>)}</ul></>}
    <h3>Evidencias</h3>{d.l.length ? <div class="pics">{d.l.map((e) => <figure>{e.data ? <img src={e.data} alt={e.name} /> : null}<figcaption>{e.name}. {X.nameOf(e.by)}, {X.fmtTime(e.at)}</figcaption></figure>)}</div> : <p>Sin evidencias.</p>}
    {d.c.length > 0 && <><h3>Comentarios</h3>{d.c.map((x) => <p class="pre"><b>{X.nameOf(x.uid)}</b>, {X.fmtTime(x.at)}: {x.text}</p>)}</>}
    <h3>Historial</h3><ul>{d.a.map((x) => <li>{X.fmtTime(x.at)}: {X.nameOf(x.uid)} {x.text}</li>)}</ul></div>
    <footer><button class="btn pri" onClick={() => window.print()}><Icon n="print" />Imprimir o guardar PDF</button></footer></>}</div></Modal>;
}

export function MoveTask({ t, bid, close }) {
  const b = S.boards[bid], out = Object.keys(t.assignees || {}).filter((u) => !X.isMember(bid, u)), [busy, sb] = useState(false);
  return <Modal title="Mover a otro tablero" close={close}><div class="body"><p>«{t.title}» pasará de <b>{S.boards[t.bid]?.name}</b> a <b>{b.name}</b> con sus evidencias, comentarios e historial. Recibirá un código nuevo.</p>
    {out.length > 0 && <p>{out.map(X.nameOf).join(', ')} no participa en {b.name}: se agregará y podrá ver todas sus tareas.</p>}
    <p class="muted">Quienes no participen en {b.name} dejarán de ver esta tarea.</p>
    <footer><button class="btn" onClick={close}>Cancelar</button><button class="btn pri" autofocus disabled={busy} onClick={async () => { sb(true); if (await X.moveTask(t, bid)) close(); else sb(false); }}>{busy ? 'Moviendo…' : 'Mover'}</button></footer></div></Modal>;
}

export function TaskPanel({ t, close, move }) {
  const can = X.canEdit(t), boss = X.isBoss();
  const com = useOn(`comments/${t.bid}/${t.id}`), hist = useOn('activity/' + t.bid, { by: 'tid', eq: t.id });
  const [title, sT] = useState(t.title), [desc, sD] = useState(t.desc || ''), [msg, sM] = useState(''), [step, sS] = useState(''), [who, sW] = useState(false), [ask, sA] = useState(null), [tab, sTab] = useState('c');
  useEffect(() => sT(t.title), [t.title]); useEffect(() => sD(t.desc || ''), [t.desc]);
  const check = Object.entries(t.checklist || {}), dn = check.filter(([, c]) => c.done).length;
  const share = async () => { try { await navigator.clipboard.writeText(link(t)); X.toast('Enlace copiado'); } catch { X.toast(link(t)); } };
  const wa = 'https://wa.me/?text=' + encodeURIComponent(`${X.code(t)} ${t.title}\nEstado: ${SL[t.status]}${t.due ? '\nVence: ' + X.fmtDate(t.due) : ''}\n${link(t)}`);
  const send = (e) => { e.preventDefault(); if (msg.trim()) { X.comment(t, msg.trim()); sM(''); } };
  return <Modal title={X.code(t) + ', ' + (S.boards[t.bid]?.name || '')} close={close} side><div class="body task">
    {can ? <textarea class="title" rows={1} aria-label="Título" maxLength={200} value={title} ref={(e) => { if (e && !CSS.supports('field-sizing', 'content')) { const h = () => { e.style.height = 'auto'; e.style.height = e.scrollHeight + 'px'; }; h(); document.fonts?.ready.then(h); } }} onInput={(e) => sT(e.target.value.replace(/\n/g, ' '))} onBlur={() => { const v = title.trim(); if (!v) sT(t.title); else if (v !== t.title) X.patch(t, { title: v }, 'cambió el título a «' + v + '»'); }} /> : <h1 class="title">{t.title}</h1>}
    <Trace t={t} big />
    {t.blocked && <div class="alert"><Icon n="stop" /><span><b>Detenida</b> {X.ago(t.blocked.at)} por {X.nameOf(t.blocked.by)}: {t.blocked.reason}</span>{can && <button class="btn" onClick={() => X.setBlocked(t, null)}><Icon n="play" />Reanudar</button>}</div>}
    <div class="steps" role="group" aria-label="Estado">{STATUS.map((s) => <button class={'s-' + s} aria-pressed={t.status === s} disabled={!can} onClick={() => X.setStatus(t, s)}>{SL[s]}</button>)}</div>
    {t.status === 'revision' && boss && <div class="row wrap review"><span>¿El trabajo está conforme?</span><button class="btn good" onClick={() => X.setStatus(t, 'hecha')}><Icon n="ok" />Aprobar y cerrar</button><button class="btn" onClick={() => sA('back')}><Icon n="undo" />Devolver</button></div>}
    <div class="meta">
      <div><span class="lb">Responsables</span><div class="row wrap">{Object.keys(t.assignees || {}).map((u) => <span class="who"><Avatar u={u} s={24} />{X.nameOf(u)}</span>)}{!t.assignees && <span class="muted">Sin asignar</span>}{can && <button class="lk" onClick={() => sW(!who)}>{who ? 'Listo' : 'Cambiar'}</button>}</div>{who && <People ids={X.candidates(t.bid)} v={Object.keys(t.assignees || {})} set={(v) => X.setAssignees(t, v)} />}</div>
      <label><span class="lb">Fecha límite</span><input type="date" class={X.isLate(t) ? 'red' : ''} disabled={!can} value={t.due || ''} onChange={(e) => X.patch(t, { due: e.target.value || null }, e.target.value ? 'cambió la fecha límite al ' + X.fmtDate(e.target.value) : 'quitó la fecha límite')} /></label>
      <label><span class="lb">Prioridad</span><select disabled={!can} value={t.priority} onChange={(e) => X.patch(t, { priority: e.target.value }, 'cambió la prioridad a ' + PL[e.target.value])}>{Object.entries(PL).map(([k, l]) => <option value={k}>{l}</option>)}</select></label>
      {S.me.role === 'admin' && X.boardList().length > 1 && <label><span class="lb">Tablero</span><select value={t.bid} onChange={(e) => { const v = e.target.value; e.target.value = t.bid; move(t, v); }}>{X.boardList().map((b) => <option value={b.id}>{b.name}</option>)}</select></label>}
      <label><span class="lb">Se repite</span><select disabled={!can} value={t.repeat || ''} onChange={(e) => X.patch(t, { repeat: e.target.value || null }, 'cambió la repetición')}><option value="">No</option>{Object.entries(X.REP).map(([k, l]) => <option value={k}>{l}</option>)}</select></label>
    </div>
    {(can || desc) && <section><h3>Instrucciones</h3>{can ? <textarea rows={Math.min(10, Math.max(2, desc.split('\n').length + 1))} aria-label="Instrucciones" placeholder="Qué hacer, dónde y con qué cuidado" value={desc} onInput={(e) => sD(e.target.value)} onBlur={() => desc !== (t.desc || '') && X.patch(t, { desc }, 'editó las instrucciones')} /> : <p class="pre">{desc}</p>}</section>}
    {(can || check.length > 0) && <section><h3>Pasos {check.length > 0 && <span class="muted">{dn} de {check.length}</span>}</h3>{check.length > 0 && <div class="pbar"><i style={`width:${dn / check.length * 100}%`} /></div>}
      {check.map(([id, c]) => <div class="item" key={id}><label class="ck"><input type="checkbox" checked={c.done} disabled={!can} onChange={(e) => X.checkItem(t, id, e.target.checked)} /><span class={c.done ? 'done' : ''}>{c.text}{c.done && c.by && <small class="muted"> {X.nameOf(c.by).split(' ')[0]}, {X.fmtTime(c.at)}</small>}</span></label>{can && <button class="ib" aria-label={'Quitar paso ' + c.text} onClick={() => X.delItem(t, id)}><Icon n="x" s={14} /></button>}</div>)}
      {can && <form class="row" onSubmit={(e) => { e.preventDefault(); if (step.trim()) { X.addItem(t, step.trim()); sS(''); } }}><input aria-label="Nuevo paso" placeholder="Agregar un paso" value={step} onInput={(e) => sS(e.target.value)} /><button class="btn" disabled={!step.trim()}>Agregar</button></form>}</section>}
    <Evidence t={t} can={can} />
    <section><Seg label="Conversación o historial" v={tab} set={sTab} o={[['c', 'Comentarios'], ['h', 'Historial']]} />
      {tab === 'c' ? <><div class="msgs">{com && !Object.keys(com).length && <p class="muted">Aún no hay comentarios.</p>}{Object.entries(com || {}).map(([id, c]) => <div class="msg" key={id}><Avatar u={c.uid} /><div><b>{X.nameOf(c.uid)}</b> <span class="muted small">{X.fmtTime(c.at)}</span>{c.uid === S.me.id && X.canWork() && <button class="lk small" onClick={() => X.delComment(t, id)}>Borrar</button>}<p class="pre">{c.text}</p></div></div>)}</div>
        {X.canWork() && <form class="row" onSubmit={send}><textarea rows={1} aria-label="Comentario" placeholder="Escribe un comentario" maxLength={4000} value={msg} onInput={(e) => sM(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && send(e)} /><button class="btn pri" aria-label="Enviar comentario" disabled={!msg.trim()}><Icon n="send" /></button></form>}</>
        : <ol class="hist">{Object.entries(hist || {}).sort((a, b) => b[1].at - a[1].at).map(([id, a]) => <li key={id}><span class="muted small">{X.fmtTime(a.at)}</span><span><b>{X.nameOf(a.uid)}</b> {a.text}</span></li>)}</ol>}</section>
    {boss && <section class="opts"><label class="ck"><input type="checkbox" checked={t.needEvidence} onChange={(e) => X.patch(t, { needEvidence: e.target.checked }, e.target.checked ? 'exigió evidencia' : 'quitó la exigencia de evidencia')} /><span>Exigir evidencia para terminarla</span></label><label class="ck"><input type="checkbox" checked={t.needReview} onChange={(e) => X.patch(t, { needReview: e.target.checked }, e.target.checked ? 'exigió revisión' : 'quitó la revisión')} /><span>La cierra un supervisor después de revisarla</span></label></section>}
    <div class="row wrap acts">{can && !t.blocked && t.status !== 'hecha' && <button class="btn" onClick={() => sA('stop')}><Icon n="stop" />Detener</button>}<button class="btn" onClick={() => sA('rep')}><Icon n="print" />Informe</button><button class="btn" onClick={share}><Icon n="link" />Copiar enlace</button><a class="btn" href={wa} target="_blank" rel="noopener"><Icon n="send" />WhatsApp</a><span class="grow" />{boss && <button class="btn bad" onClick={() => sA('del')}><Icon n="trash" />Eliminar</button>}</div>
    {ask === 'stop' && <Ask title="Detener la tarea" label="Qué la tiene detenida" action="Detener" close={() => sA(null)} done={(r) => X.setBlocked(t, r)} />}
    {ask === 'back' && <Ask title="Devolver al responsable" label="Qué falta o hay que corregir" action="Devolver" close={() => sA(null)} done={(r) => X.setStatus(t, 'curso', r)} />}
    {ask === 'del' && <Confirm title="Eliminar tarea" text="Se eliminarán la tarea, sus evidencias y comentarios. No se pueden recuperar." action="Eliminar" close={() => sA(null)} done={async () => { close(); if (await X.removeTask(t)) X.toast('Tarea eliminada'); }} />}
    {ask === 'rep' && <Report t={t} close={() => sA(null)} />}
  </div></Modal>;
}
