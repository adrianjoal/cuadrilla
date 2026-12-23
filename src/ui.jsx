import { useEffect, useRef, useState } from 'preact/hooks';
import { Inbox, Columns3, CalendarDays, ChartNoAxesColumn, Users, Bell, Plus, Search, X, Paperclip, MessageSquare, SquareCheck, Repeat, Camera, FileText, Trash2, Download, Settings, LogOut, List, Check, OctagonPause, Play, Printer, Link, Send, ChevronLeft, ChevronRight, Undo2 } from 'lucide';
import { S, isMember, segments, STATUS, SL, PL, nameOf, code, isLate, dueText, evs, coms, dur, fmtDate } from './store.js';

const I = { inbox: Inbox, board: Columns3, cal: CalendarDays, chart: ChartNoAxesColumn, users: Users, bell: Bell, plus: Plus, search: Search, x: X, clip: Paperclip, msg: MessageSquare, check: SquareCheck, ok: Check, rep: Repeat, cam: Camera, file: FileText, trash: Trash2, down: Download, gear: Settings, out: LogOut, list: List, stop: OctagonPause, play: Play, print: Printer, link: Link, send: Send, left: ChevronLeft, right: ChevronRight, undo: Undo2 };
export const Icon = ({ n, s = 18 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{I[n].map(([T, a]) => <T {...a} />)}</svg>;

const HUES = [212, 12, 158, 275, 38, 330, 190, 95];
const hue = (id) => HUES[[...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];
export const Avatar = ({ u, s = 26 }) => { const n = nameOf(u); return <span class="av" title={n} style={`width:${s}px;height:${s}px;font-size:${s * .4}px;background:hsl(${hue(u)} 42% 38%)`}>{n.split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase()}</span>; };
export const Avatars = ({ t }) => { const a = Object.keys(t.assignees || {}); return <span class="avs">{a.length ? a.slice(0, 3).map((u) => <Avatar u={u} key={u} />) : <span class="muted small">Sin asignar</span>}{a.length > 3 && <span class="muted small">+{a.length - 3}</span>}</span>; };

// Traza: cuánto tiempo pasó la tarea en cada estado y dónde cae el plazo.
export function Trace({ t, big }) {
  const sg = segments(t); if (!sg.length) return null;
  const due = t.due ? +new Date(t.due + 'T23:59') : 0, a = sg[0].at, end = sg.at(-1).to, z = Math.max(end, due, a + 36e5), pc = (x) => (x - a) / (z - a) * 100;
  const txt = sg.map((x) => `${SL[x.s]} ${dur(x.to - x.at)}`).join(', ');
  return <div class={'trace' + (big ? ' big' : '')}>
    <div class="bar" role="img" aria-label={'Tiempo por estado: ' + txt} title={txt}>
      {sg.map((x) => <i class={'s-' + x.s} style={`left:${pc(x.at)}%;width:${Math.max(1.5, pc(x.to) - pc(x.at))}%`} />)}
      {due > 0 && <b class={end > due ? 'over' : ''} style={`left:${Math.min(99.4, Math.max(0, pc(due)))}%`} />}
    </div>
    {big && <div class="leg">{STATUS.slice(0, 3).map((s) => { const m = sg.filter((x) => x.s === s).reduce((n, x) => n + x.to - x.at, 0); return m > 0 && <span><i class={'dot s-' + s} />{SL[s]}: {dur(m)}</span>; })}{due > 0 && <span><i class="tick" />Plazo: {fmtDate(t.due)}</span>}</div>}
  </div>;
}

export function Card({ t, open, drag, showBoard, showStatus }) {
  const c = Object.values(t.checklist || {}), dn = c.filter((x) => x.done).length, late = isLate(t);
  return <button class={'card' + (late ? ' late' : '') + (t.blocked ? ' stop' : '')} draggable={!!drag} onDragStart={(e) => { e.dataTransfer.setData('text', t.bid + '/' + t.id); e.dataTransfer.effectAllowed = 'move'; }} onClick={() => open(t)}>
    <span class="row small muted"><span>{code(t)}</span>{showBoard && <span class="ell">{S.boards[t.bid]?.name}</span>}<span class="grow" />{t.priority === 'alta' && <span class="prio">Prioridad alta</span>}</span>
    <span class="ct">{t.title}</span>
    {t.blocked && <span class="stopmsg"><Icon n="stop" s={14} />{t.blocked.reason}</span>}
    <Trace t={t} />
    <span class="row small">
      {showStatus && <span class="st"><i class={'dot s-' + t.status} />{SL[t.status]}</span>}
      {t.due && <span class={late ? 'red' : 'muted'}>{dueText(t)}</span>}
      {c.length > 0 && <span class="muted ic"><Icon n="check" s={14} />{dn}/{c.length}</span>}
      {(evs(t) > 0 || t.needEvidence) && <span class={'ic ' + (evs(t) ? 'muted' : 'need')} title={evs(t) ? 'Evidencias' : 'Falta evidencia'}><Icon n="clip" s={14} />{evs(t)}</span>}
      {coms(t) > 0 && <span class="muted ic"><Icon n="msg" s={14} />{coms(t)}</span>}
      <span class="grow" /><Avatars t={t} />
    </span>
  </button>;
}

export function Modal({ title, close, children, wide, side }) {
  const r = useRef();
  useEffect(() => { const prev = document.activeElement; const f = r.current.querySelector('[autofocus]') || r.current; f.focus();
    const k = (e) => { if (e.key === 'Escape' && [...document.querySelectorAll('.modal')].at(-1) === r.current) { e.stopPropagation(); close(); } if (e.key === 'Tab') { const q = [...r.current.querySelectorAll('button,input,select,textarea,a[href]')].filter((x) => !x.disabled && x.offsetParent); if (!q.length || !r.current.contains(document.activeElement)) return; if (e.shiftKey && (document.activeElement === q[0] || document.activeElement === r.current)) { e.preventDefault(); q.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === q.at(-1)) { e.preventDefault(); q[0].focus(); } } };
    document.addEventListener('keydown', k); return () => { document.removeEventListener('keydown', k); prev?.focus?.(); }; }, []);
  return <div class={'veil' + (side ? ' side' : '')} onMouseDown={(e) => e.target === e.currentTarget && close()}>
    <div class={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={r}>
      <header><h2>{title}</h2><button class="ib" onClick={close} aria-label="Cerrar"><Icon n="x" /></button></header>{children}</div></div>;
}
export const Field = ({ l, children, hint }) => <label class="f"><span>{l}</span>{children}{hint && <small class="muted">{hint}</small>}</label>;
export const Seg = ({ v, set, o, label }) => <div class="seg" role="group" aria-label={label}>{o.map(([k, l]) => <button type="button" aria-pressed={v === k} onClick={() => set(k)}>{l}</button>)}</div>;
export const People = ({ ids, v, set, bid }) => <div class="people">{ids.length ? ids.map((u) => <button type="button" aria-pressed={v.includes(u)} onClick={() => set(v.includes(u) ? v.filter((x) => x !== u) : [...v, u])}><Avatar u={u} s={24} />{nameOf(u)}</button>) : <span class="muted small">Todavía no hay personas disponibles.</span>}{bid && v.some((u) => ids.includes(u) && !isMember(bid, u)) && <small class="muted pnote">{v.filter((u) => ids.includes(u) && !isMember(bid, u)).map(nameOf).join(', ')} no participa en este tablero: se agregará y podrá ver todas sus tareas.</small>}</div>;
export const Empty = ({ t, children }) => <div class="empty"><strong>{t}</strong><p>{children}</p></div>;
export { PL };
