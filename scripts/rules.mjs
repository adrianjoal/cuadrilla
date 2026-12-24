// Genera database.rules.json. Roles: admin, supervisor, miembro, lector.
import { writeFileSync } from 'node:fs';
const me = "root.child('users/'+auth.uid)";
const activo = `auth!=null && ${me}.child('status').val()==='activo'`;
const rol = `${me}.child('role').val()`;
const admin = `${activo} && ${rol}==='admin'`;
const ve = `${activo} && (${rol}==='admin' || root.child('boards/'+$bid+'/members/'+auth.uid).exists())`;
const trabaja = `${ve} && ${rol}!=='lector'`;
const jefe = `${ve} && (${rol}==='admin' || ${rol}==='supervisor')`;
const T = "root.child('tasks/'+$bid+'/'+$tid)";
const mia = `(${T}.child('createdBy').val()===auth.uid || ${T}.child('assignees/'+auth.uid).exists())`;
const mias = `(data.child('createdBy').val()===auth.uid || data.child('assignees/'+auth.uid).exists())`;
const igual = (k) => `newData.child('${k}').val()===data.child('${k}').val()`;
const evidencia = "root.child('evidence/'+$bid+'/'+$tid).exists()";
// Cerrar una tarea exige evidencia si la tarea la pide.
const cierre = `(newData.child('status').val()!=='hecha' || newData.child('needEvidence').val()!==true || data.child('status').val()==='hecha' || ${evidencia})`;
const forma = `newData.child('title').isString() && newData.child('title').val().length>0 && newData.child('title').val().length<=200 && newData.child('status').isString() && newData.child('status').val().matches(/^(pendiente|curso|revision|hecha)$/) && newData.child('needEvidence').isBoolean() && newData.child('needReview').isBoolean() && newData.child('createdBy').isString()`;
const nueva = `!data.exists() && newData.child('createdBy').val()===auth.uid && newData.child('status').val()==='pendiente'`;
const propia = `data.exists() && ${mias} && data.child('status').val()!=='hecha' && ${igual('createdBy')} && ${igual('needEvidence')} && ${igual('needReview')} && (newData.child('status').val()!=='hecha' || data.child('needReview').val()===false)`;
const tarea = `(${jefe} && !newData.exists()) || (${jefe} && ${forma} && ${cierre} && (${nueva} || (data.exists() && ${igual('createdBy')}))) || (${trabaja} && ${forma} && ${cierre} && (${nueva} || (${propia})))`;
// Mover entre tableros (solo administrador): la tarea aparece en el destino y desaparece del origen
// en la misma operación, sin cambiar autor ni estado. 'from' indica el origen mientras se copian los archivos.
const F = "newData.child('from').val()";
const mueve = `${admin} && !data.exists() && ${forma} && newData.child('from').isString() && newData.parent().parent().parent().child('boards/'+$bid).exists() && root.child('tasks/'+${F}+'/'+$tid+'/createdBy').val()===newData.child('createdBy').val() && root.child('tasks/'+${F}+'/'+$tid+'/status').val()===newData.child('status').val() && !newData.parent().parent().child(${F}+'/'+$tid).exists()`;
const NF = "newData.parent().parent().parent().child('tasks/'+$bid+'/'+$tid+'/from').val()";
const conTarea = `${admin} && !data.exists() && root.child('tasks/'+${NF}+'/'+$tid).exists() && !root.child('tasks/'+$bid+'/'+$tid).exists()`;
const OA = `root.child('activity/'+${F}+'/'+$aid)`;
const historial = `${admin} && !data.exists() && newData.child('from').isString() && ${OA}.exists() && ` + ['uid', 'at', 'tid', 'text', 'type'].map((k) => `newData.child('${k}').val()===${OA}.child('${k}').val()`).join(' && ');
const archivo = `${admin} && !data.exists() && newData.isString() && newData.val().length<10000000 && ${T}.child('from').isString() && root.child('files/'+${T}.child('from').val()+'/'+$tid+'/'+$eid).exists()`;
// Eliminar un tablero (solo administrador): su contenido, historial incluido, solo se borra junto con el tablero.
const borraTablero = `${admin} && !newData.exists() && !newData.parent().parent().child('boards/'+$bid).exists()`;
const borraJefe = `${jefe} && !newData.exists()`;
const rules = { rules: { '.read': false, '.write': false,
  meta: { owner: { '.read': 'auth!=null', '.write': 'auth!=null && !data.exists() && newData.val()===auth.uid' } },
  users: { '.read': activo, $uid: {
    '.read': 'auth!=null && auth.uid===$uid',
    // El primero en entrar queda como administrador; el resto espera aprobación.
    '.write': `(${admin} && newData.exists()) || (auth!=null && auth.uid===$uid && !data.exists() && newData.child('email').val()===auth.token.email && ((newData.child('status').val()==='pendiente' && newData.child('role').val()==='miembro') || (!root.child('meta/owner').exists() && newData.parent().parent().child('meta/owner').val()===auth.uid && newData.child('status').val()==='activo' && newData.child('role').val()==='admin')))`,
    '.validate': "newData.hasChildren(['name','email','role','status'])",
    name: { '.write': 'auth!=null && auth.uid===$uid && data.exists() && newData.isString()', '.validate': 'newData.isString() && newData.val().length>0 && newData.val().length<=80' },
    role: { '.validate': "newData.isString() && newData.val().matches(/^(admin|supervisor|miembro|lector)$/)" },
    status: { '.validate': "newData.isString() && newData.val().matches(/^(activo|pendiente|bloqueado)$/)" } } },
  boards: { '.read': admin, $bid: { '.read': ve,
    '.write': `(${admin} && !newData.exists()) || newData.exists() && ((${admin}) || (${activo} && ${rol}==='supervisor' && newData.child('members/'+auth.uid).exists() && (!data.exists() || data.child('members/'+auth.uid).exists())))`,
    '.validate': "newData.hasChildren(['name','code'])" } },
  userBoards: { $uid: { '.read': 'auth!=null && auth.uid===$uid', $bid: { '.write': `${activo} && (${rol}==='admin' || (${rol}==='supervisor' && newData.parent().parent().parent().child('boards/'+$bid+'/members/'+auth.uid).exists()))` } } },
  tasks: { $bid: { '.read': ve, '.write': borraTablero, $tid: { '.write': `(${tarea}) || (${mueve})` } } },
  seq: { $bid: { '.read': ve, '.write': `(${borraTablero}) || (${trabaja} && newData.exists())`, '.validate': 'newData.isNumber()' } },
  counts: { $bid: { '.read': ve, '.write': borraTablero, $tid: { '.write': trabaja } } },
  comments: { $bid: { '.write': borraTablero, $tid: { '.read': ve, '.write': `(${borraJefe}) || (${conTarea})`, $cid: { '.write': `${trabaja} && ((!data.exists() && newData.child('uid').val()===auth.uid && newData.child('text').isString() && newData.child('text').val().length<=4000) || (!newData.exists() && data.child('uid').val()===auth.uid))` } } } },
  // El historial solo se agrega: no se edita ni se borra por separado; desaparece solo si se elimina el tablero completo.
  activity: { $bid: { '.read': ve, '.write': borraTablero, '.indexOn': ['tid'], $aid: { '.write': `(${trabaja} && !data.exists() && newData.child('uid').val()===auth.uid && newData.child('at').val()===now) || (${historial})` } } },
  evidence: { $bid: { '.write': borraTablero, $tid: { '.read': ve, '.write': `(${borraJefe}) || (${conTarea})`, $eid: { '.write': `${trabaja} && ((!data.exists() && newData.child('by').val()===auth.uid && (${mia} || ${jefe}) && ${T}.child('status').val()!=='hecha') || (!newData.exists() && data.child('by').val()===auth.uid && ${T}.child('status').val()!=='hecha'))` } } } },
  files: { $bid: { '.write': borraTablero, $tid: { '.read': ve, '.write': borraJefe, $eid: { '.write': `(${archivo}) || (${admin} && !newData.exists() && !${T}.exists()) || ${trabaja} && ((!data.exists() && newData.isString() && newData.val().length<10000000 && newData.parent().parent().parent().parent().child('evidence/'+$bid+'/'+$tid+'/'+$eid+'/by').val()===auth.uid && (${mia} || ${jefe})) || (!newData.exists() && root.child('evidence/'+$bid+'/'+$tid+'/'+$eid+'/by').val()===auth.uid && ${T}.child('status').val()!=='hecha'))` } } } },
  notif: { $uid: { '.read': 'auth!=null && auth.uid===$uid', $nid: { '.write': `auth!=null && (auth.uid===$uid || (${activo} && !data.exists() && newData.child('by').val()===auth.uid))` } } },
} };
writeFileSync('database.rules.json', JSON.stringify(rules, null, 2));
