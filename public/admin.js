const $ = id => document.getElementById(id);
const paths = {
  trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  calendar:'M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8 3v4m8-4v4M3 10h18M8 15l2.5 2.5L16 13',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-1a8 6 0 0 1 16 0v1',
  lock:'M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm6 5v2',
  add:'M5 12h14M12 5v14',
  history:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
  note:'M13 4H6q-3 0-3 3v11q0 3 3 3h11q3 0 3-3v-6M9 15l1-4 9-9 3 3-9 9Z',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  left:'M15 6l-6 6 6 6',
  right:'M9 6l6 6-6 6',
  check:'M4 13l5 5L20 6',
  shield:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5ZM8 12l3 3 5-6',
  stop:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM6 6l12 12'
};
const svgNS='http://www.w3.org/2000/svg';
function icon(name) {
  const svg=document.createElementNS(svgNS,'svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svgNS,'path');
  path.setAttribute('d',paths[name]);
  svg.append(path);
  return svg;
}
for(const [id,symbol] of Object.entries({
  appointments:'calendar',manage:'clock',prev:'left',next:'right',booked:'calendar',
  openSlots:'clock',closedSlots:'stop',sessionView:'note',pastView:'history'
})) $(id).prepend(icon(symbol));
for(const id of ['user','token','account','password','confirm','code']) {
  $(id).parentElement.prepend(icon(['user','account'].includes(id)?'user':'lock'));
}
document.querySelector('#record small').prepend(icon('shield'));
document.querySelector('#login .primary').append(icon('arrow'));
document.querySelector('#chart .primary').prepend(icon('check'));
document.querySelector('#add button').prepend(icon('add'));
const silk=document.querySelector('.silk g');
for(let i=0;i<54;i++) {
  const wave=document.createElementNS(svgNS,'path');
  wave.setAttribute('d',`M0 ${302-i} C280 ${305-i*5} 390 ${-85+i*6} 560 ${116+i*2} S810 ${360-i*7} 940 ${-80+i*4}`);
  silk.append(wave);
}
function historyView(show) {
  $('history').hidden=!show;
  $('editor').hidden=show;
  $('sessionView').setAttribute('aria-pressed',!show);
  $('pastView').setAttribute('aria-pressed',show);
}
$('sessionView').onclick=()=>{historyView(false);remember()};
$('pastView').onclick=()=>{historyView(true);remember()};
$('booked').onclick=()=>tab(false);
$('openSlots').onclick=$('closedSlots').onclick=()=>tab(true);
let reception=false, readOnly, token, selected, version, today, dirty=false, timer, currentDate;
const stamp = start => new Date(start).toLocaleString('es-CL',{timeZone:'America/Santiago',dateStyle:'medium',timeStyle:'short'});
let noticeTimer;
function message(text) {
  clearTimeout(noticeTimer);
  $('status').textContent=text;
  $('status').hidden=!text;
  if(text) noticeTimer=setTimeout(()=>message(''),2400);
}
function popup(text,confirmLabel) {
  stopLoading();
  message('');
  const dialog=$('notice');
  $('noticeText').textContent=text;
  $('accept').textContent=confirmLabel || 'Entendido';
  $('cancel').hidden=!confirmLabel;
  $('cancel').textContent=confirmLabel==='Sí, cancelar cita'?'Conservar cita':'Volver';
  dialog.returnValue='';
  dialog.showModal();
  return new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='ok'),{once:true}));
}
function tab(hours) {
  $('schedule').hidden=hours;
  $('record').hidden=hours;
  $('availability').hidden=!hours;
  $('appointments').setAttribute('aria-pressed',!hours);
  $('manage').setAttribute('aria-pressed',hours);
  remember();
}
$('appointments').onclick=()=>tab(false);
$('manage').onclick=()=>tab(true);
$('reveal').onclick=()=>{
  const show=$('token').type==='password';
  $('token').type=show?'text':'password';
  $('reveal').setAttribute('aria-pressed',show);
  $('reveal').setAttribute('aria-label',show?'Ocultar contraseña':'Mostrar contraseña');
};
function week(date) {
  const start=new Date(date+'T12:00:00Z');
  $('dayTitle').textContent=start.toLocaleDateString('es-CL',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
  start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
  $('week').replaceChildren();
  for(const label of ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom']) {
    const value=start.toISOString().slice(0,10);
    const button=node('button',label);
    button.append(node('strong',start.getUTCDate()));
    button.setAttribute('aria-pressed',date===value);
    if(value===today) button.setAttribute('aria-current','date');
    button.onclick=run(()=>day(value));
    $('week').append(button);
    start.setUTCDate(start.getUTCDate()+1);
  }
}
const viewKey='agenda.view';
function saveView(view){
  try {
    if(view) sessionStorage.setItem(viewKey,JSON.stringify(view));
    else sessionStorage.removeItem(viewKey);
  } catch { /* El panel también funciona con el almacenamiento bloqueado. */ }
}
function lock() {
  saveView(null);
  dirty=false;
  if(token) api('logout').catch(()=>{});
  token = '';
  $('manualBooking').reset();
  $('chart').reset();
  $('desk').hidden=true;
  location.replace('/admin');
}
function resetTimer() {
  clearTimeout(timer);
  if (token) timer = setTimeout(lock,15*60000);
}
for (const event of ['keydown','pointerdown']) document.addEventListener(event,resetTimer);
window.addEventListener('pageshow',e=>{if(e.persisted) location.reload()});
window.addEventListener('beforeunload',e=>{if(token && dirty) e.preventDefault()});
const profile=$('profile');
document.addEventListener('click',event=>{
  if(!profile.contains(event.target) || event.target.closest('button')) profile.open=false;
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && profile.open){
    profile.open=false;
    profile.querySelector('summary').focus();
  }
});
profile.addEventListener('focusout',event=>{
  if(event.relatedTarget && !profile.contains(event.relatedTarget)) profile.open=false;
});
$('exit').onclick = async () => {if(await discard()) lock()};
$('chart').oninput = () => dirty=true;
function discard(){return !dirty || popup('¿Descartar los cambios sin guardar?','Descartar')}
const loadingLabels={
  login:'Iniciando sesión', day:'Cargando agenda', chart:'Abriendo ficha',
  save:'Guardando ficha', hour:'Actualizando horario', deleteHour:'Eliminando hora',
  recoveryStatus:'Preparando recuperación', reset:'Actualizando contraseña'
};
let loadingDelay;
function stopLoading() {
  clearTimeout(loadingDelay);
  loadingDelay=undefined;
  $('loading').hidden=true;
}
async function api(action,fields={}) {
  if(loadingLabels[action]) {
    $('load-label').textContent=loadingLabels[action];
    // Las solicitudes encadenadas comparten el mismo indicador.
    loadingDelay ??= setTimeout(()=>{ $('loading').hidden=false; },250);
  }
  const response=await fetch('/api/admin',{method:'POST',keepalive:action==='logout',headers:{...(typeof token==='string' && token?{Authorization:'Bearer '+token}:{}),'X-Admin-User':$(action==='reset'?'account':'user').value.trim().toLowerCase(),'Content-Type':'application/json'},body:JSON.stringify({action,...fields})});
  const result=await response.json();
  if(response.status===401 && token && action!=='logout') lock();
  if(!response.ok) throw new Error(result.error);
  return result;
}
function run(task) {
  return async event => {
    event.preventDefault();
    profile.inert=$('recovery').inert=$('desk').inert=$('login').inert=true;
    message('');
    try { await task(); remember(); }
    catch(error){ await popup(error.message || 'No se pudo conectar.'); }
    finally {
      stopLoading();
      profile.inert=$('recovery').inert=$('desk').inert=$('login').inert=false;
    }
  };
}
function node(tag,text) {
  const element=document.createElement(tag);
  element.textContent=text;
  return element;
}
const labels={administrador:'Administradora',psicologa:'Psicóloga',recepcionista:'Recepcionista'};
const permissions={
  administrador:'Usuarios, agenda y fichas clínicas',
  psicologa:'Citas, horarios y fichas clínicas',
  recepcionista:'Consulta, reserva y cancelación de citas'
};
function showAccounts(users,changed){
  const members=$('members');
  members.replaceChildren();
  const self=$('handle').textContent.slice(1);
  const ordered=[...users].sort((a,b)=>Number(b.username===self)-Number(a.username===self));
  for(const {username,displayName,role,enabled} of ordered){
    const name=displayName || username;
    const card=node('article','');
    card.dataset.role=role;
    card.dataset.enabled=String(enabled);
    const avatar=node('span',name.split(/[. ]+/).slice(0,2).map(part=>part[0]).join('').toUpperCase());
    avatar.className='member-avatar';
    avatar.setAttribute('aria-hidden','true');
    const state=node('span',enabled?'Activo':'Suspendido');
    state.className='member-state';
    const identity=node('div','');
    identity.className='member-id';
    identity.append(node('h3',name),node('span','@'+username));
    const access=node('div','');
    access.className='member-access';
    access.append(node('strong',labels[role]),node('span',permissions[role]));
    card.append(avatar,state,identity,access);
    if(role==='administrador'){
      const own=node('span','Tu cuenta');
      own.className='own-account';
      own.prepend(icon('shield'));
      card.append(own);
    } else {
      const action=enabled?'Suspender':'Reactivar';
      const button=node('button',action+' acceso');
      button.prepend(icon(enabled?'stop':'check'));
      button.setAttribute('aria-label',action+' acceso de '+name);
      button.onclick=run(async()=>{
        const detail=enabled?' Se cerrará su acceso al panel y se conservarán las citas y fichas.':' Recuperará los permisos de su rol.';
        if(!await popup('¿'+action+' el acceso de '+name+'?'+detail,action)) return;
        const result=await api('setEnabled',{target:username,enabled:!enabled});
        showAccounts(result.users,username);
        message('Acceso de '+name+(enabled?' suspendido.':' reactivado.'));
      });
      card.append(button);
      if(changed===username) requestAnimationFrame(()=>button.focus({preventScroll:true}));
    }
    members.append(card);
  }
  $('accounts').hidden=false;
  $('team').setAttribute('aria-expanded','true');
}
function closeTeam(){
  $('accounts').hidden=true;
  $('team').setAttribute('aria-expanded','false');
  profile.querySelector('summary').focus();
}
$('teamNote').prepend(icon('lock'));
$('closeTeam').onclick=()=>{closeTeam();remember()};
$('team').prepend(icon('user'));
$('team').onclick=run(async()=>{
  if(!$('accounts').hidden) return closeTeam();
  showAccounts((await api('users')).users);
  requestAnimationFrame(()=>$('closeTeam').focus({preventScroll:true}));
});
$('login').onsubmit=run(async()=>{
  const password=$('token').value;
  const config=await api('login',{password});
  await enterPanel(config,password);
});
async function enterPanel(config,password,saved){
  token=config.role ? true : password;
  $('token').value='';
  $('access').hidden=$('home').hidden=true;
  $('tabs').hidden=false;
  $('login').hidden=true;
  $('desk').hidden=$('profile').hidden=false;
  resetTimer();
  today=config.today;
  $('duration').textContent=config.duration+' min por sesión. Los cambios afectan solo esta fecha y no cancelan citas.';
  readOnly=config.readOnly;
  reception=config.role==='recepcionista';
  const username=$('user').value.trim().toLowerCase();
  const name=config.displayName || username;
  $('signedIn').textContent=name;
  $('avatar').textContent=name.split(/[. ]+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
  $('roleLabel').textContent=labels[config.role] || 'Agenda';
  $('handle').textContent='@'+username;
  $('team').hidden=config.role!=='administrador';
  if(readOnly) {
    $('empty').textContent='Modo consulta. Las fichas y los cambios de horario se habilitarán al conectar el almacenamiento permanente.';
    $('duration').textContent=config.duration+' min por sesión · Solo lectura';
  }
  tab(Boolean(saved?.hours));
  await day(saved?.date || today);
}
const bookingForm=$('manualBooking');
function closeBooking() {
  bookingForm.reset();
  bookingForm.hidden=true;
  $('newBooking').hidden=false;
}
$('cancelBooking').onclick=()=>{closeBooking();remember()};
$('newBooking').onclick=async()=>{
  if($('bookingHour').options.length<2) {
    await popup('No hay horas libres. Elige otro día o habilita una hora en Disponibilidad.');
    return;
  }
  if(!(await discard())) return;
  dirty=false;
  $('chart').hidden=true;
  $('empty').hidden=false;
  $('newBooking').hidden=true;
  bookingForm.hidden=false;
  $('bookingHour').focus();
  remember();
};
bookingForm.onsubmit=run(async()=>{
  const date=currentDate, hour=$('bookingHour').value;
  const name=$('bookingName').value.trim(), email=$('bookingEmail').value.trim();
  const consent=$('bookingConsent').checked;
  if(name.length<2) return popup('Revisa el nombre del paciente.');
  if(!await popup('¿Agendar a '+name+' el '+$('bookingDate').textContent+' a las '+hour+' y enviar la invitación a '+email+'?', 'Agendar y enviar')) return;
  const result=await api('book',{date,hour,name,email,consent});
  closeBooking();
  await popup(result.review?'Cita registrada. Revisa la invitación en Google Calendar antes de reenviarla. No vuelvas a reservar.':'Cita registrada para las '+hour+'. Google Calendar enviará la invitación.');
  await day(date);
});
async function day(date) {
  if(!date || !(await discard())){ $('date').value=currentDate; return; }
  currentDate=$('date').value=date;
  closeBooking();
  $('newBooking').hidden=true;
  week(date);
  $('count').textContent='…';
  for(const value of document.querySelectorAll('#stats b')) value.textContent='–';
  dirty=false;
  $('chart').hidden=true;
  $('empty').hidden=false;
  $('record').hidden=!$('availability').hidden;
  chartOpeners.clear();
  $('events').replaceChildren();
  $('hours').replaceChildren();
  $('add').hidden=true;
  const {events,hours,free}=await api('day',{date});
  $('count').textContent=events.length;
  const totals=[
    ['booked',events.length,'Cita'],
    ['openSlots',free.length,'Disponible'],
    ['closedSlots',hours.filter(slot=>!slot.enabled).length,'Bloqueada']
  ];
  for(const [id,total,label] of totals) {
    $(id).querySelector('b').textContent=total;
    $(id).lastChild.textContent=' '+label+(total===1?'':'s');
  }
  if(!events.length) {
    const empty=node('div','');
    empty.className='no-events';
    empty.append(icon('calendar'),node('strong','Sin citas para este día'),node('p','Selecciona otra fecha para ver sus reservas.'));
    $('events').append(empty);
  }
  for(const person of events) {
    const button=node('button',stamp(person.start)+'\n'+person.name+' · '+person.email);
    if(readOnly) { $('events').append(node('p',button.textContent)); continue; }
    const hour=new Date(person.start).toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Santiago'});
    button.replaceChildren(node('time',hour),node('strong',person.name),node('span',person.email),icon('right'));
    if(reception) {
      button.lastChild.remove();
      if(person.etag && Date.parse(person.start)>Date.now()){
        button.append(node('span','Cancelar cita'));
        button.onclick=run(()=>cancelVisit(person));
      } else button.disabled=true;
      $('events').append(button);
      continue;
    }
    const openChart=async()=>{
      if(!(await discard())) return;
      const chart=await api('chart',{id:person.id,email:person.email});
      if(!bookingForm.hidden) closeBooking();
      selected=person;
      for(const item of $('events').children) item.setAttribute('aria-pressed',item===button);
      render(chart);
      if(matchMedia('(max-width:800px)').matches) $('record').scrollIntoView({block:'start'});
    };
    chartOpeners.set(person.id,openChart);
    button.onclick=run(openChart);
    $('events').append(button);
  }
  $('add').hidden=readOnly || date<today || Date.parse(date)>Date.parse(today)+89*86400000;
  $('newBooking').hidden=$('add').hidden;
  if(reception) {
    $('add').hidden=true;
    $('duration').textContent='Selecciona Agenda para reservar una hora disponible.';
  }
  $('bookingDate').textContent=date.split('-').reverse().join('/');
  $('bookingHour').replaceChildren(...free.map(hour=>new Option(hour,hour)));
  $('bookingHour').prepend(new Option('Selecciona una hora','',true,true));
  for(const {hour,enabled,extra} of hours) {
    const row=node('div','');
    row.append(icon('clock'),node('time',hour));
    row.className='row';
    if($('add').hidden || (enabled && !free.includes(hour))) row.append(node('span',enabled?(free.includes(hour)?'Disponible':'Ocupada o pasada'):'Bloqueada'));
    else {
      const button=node('button',enabled?'Bloquear':'Habilitar');
      button.prepend(icon(enabled?'stop':'add'));
      button.setAttribute('aria-label',button.textContent+' '+hour);
      button.onclick=run(()=>change(hour,!enabled));
      const actions=node('div','');
      actions.className='hour-actions';
      actions.append(button);
      if(extra) {
        const remove=node('button','Eliminar');
        remove.className='remove-hour';
        remove.prepend(icon('trash'));
        remove.setAttribute('aria-label','Eliminar hora adicional '+hour);
        remove.onclick=run(async()=>{
          if(dirty) throw new Error('Guarda la ficha antes de modificar horarios.');
          const label=new Date(date+'T12:00:00Z').toLocaleDateString('es-CL',{dateStyle:'long',timeZone:'UTC'});
          if(!await popup('¿Eliminar la hora extra de las '+hour+' del '+label+'? No se cancelará ninguna cita.','Eliminar')) return;
          await api('deleteHour',{date,hour});
          if($('time').value===hour) $('time').value='';
          await day(date);
          message('Hora eliminada.');
        });
        actions.append(remove);
      }
      row.append(actions);
    }
    $('hours').append(row);
  }
}
async function change(hour,enabled) {
  if(dirty) throw new Error('Guarda la ficha antes de modificar horarios.');
  await api('hour',{date:currentDate,hour,enabled});
  await day(currentDate);
  message(enabled?'Hora habilitada.':'Hora bloqueada.');
}
$('add').onsubmit=run(()=>change($('time').value,true));
$('date').onchange=run(()=>day($('date').value));
$('today').onclick=run(()=>day(today));
for(const [id,step] of [['prev',-1],['next',1]]) $(id).onclick=run(()=>day(new Date(Date.parse(currentDate)+step*86400000).toISOString().slice(0,10)));
function render(chart) {
  dirty=false;
  version=chart.version;
  $('empty').hidden=true;
  $('chart').hidden=false;
  historyView(false);
  $('initials').textContent=selected.name.split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase();
  $('name').textContent=selected.name;
  $('contact').textContent=selected.email;
  $('cancelAppointment').hidden=readOnly || !selected.etag || !(Date.parse(selected.start)>Date.now());
  $('appointment').replaceChildren(icon('calendar'),stamp(selected.start));
  const session=chart.sessions.find(s=>s.id===selected.id);
  $('number').value=session?.number ?? (chart.sessions.at(-1)?.number || 0)+1;
  $('note').value=session?.note || '';
  $('reason').value=chart.reason;
  $('summary').value=chart.summary;
  $('history').replaceChildren();
  if(!chart.sessions.length) $('history').textContent='Aún no hay sesiones registradas.';
  for(const item of chart.sessions.slice().reverse()) {
    const details=node('details','');
    details.append(node('summary','Sesión '+item.number+' · '+stamp(item.start)),node('p',item.note || 'Sin resumen.'));
    $('history').append(details);
  }
}
$('cancelAppointment').onclick=run(()=>cancelVisit(selected));
async function cancelVisit(person){
  if(dirty) return popup('Guarda los cambios de la ficha antes de cancelar la cita.');
  const {id,email,name,start,etag}=person;
  if(!await popup('¿Cancelar la cita de '+name+' ('+email+') del '+stamp(start)+'? Google Calendar avisará al paciente. La ficha se conservará.', 'Sí, cancelar cita')) return;
  await api('cancel',{id,email,start,etag});
  $('chart').reset();
  selected=null;
  const hour=new Date(start).toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Santiago'});
  try {
    await day(currentDate);
  } catch {
    return popup('Cita cancelada. Actualiza la agenda para comprobar la disponibilidad.');
  }
  const free=Array.from($('bookingHour').options).some(option=>option.value===hour);
  await popup(free?'Cita cancelada. Las '+hour+' están disponibles para otro paciente.':'Cita cancelada. La hora aún no aparece libre. Revisa Disponibilidad y Google Calendar.');
}
$('chart').onsubmit=run(async()=>{
  render(await api('save',{version,id:selected.id,email:selected.email,number:Number($('number').value),
    reason:$('reason').value,summary:$('summary').value,note:$('note').value}));
  message('Ficha guardada.');
});

function showLogin() {
  $('recovery').reset();
  $('recovery').hidden=true;
  $('login').hidden=false;
  message('');
  $('token').focus();
}
$('forgot').onclick=run(async()=>{
  const result=await api('recoveryStatus');
  if(!result.enabled) return popup('La recuperación de contraseña estará disponible cuando se conecte Neon. Contacta a la creadora de la agenda.');
  if($('token').type==='text') $('reveal').click();
  $('token').value='';
  $('account').value=$('user').value;
  $('login').hidden=true;
  $('recovery').hidden=false;
});
$('back').onclick=showLogin;
$('recovery').onsubmit=run(async()=>{
  const password=$('password').value;
  if(password.trim().length<8) return popup('Usa al menos 8 caracteres sin contar espacios al inicio o al final.');
  if(password!==$('confirm').value) return popup('Las contraseñas no coinciden.');
  await api('reset',{code:$('code').value.trim().toUpperCase(),password});
  $('user').value=$('account').value;
  showLogin();
  await popup('Contraseña actualizada. Ingresa con tu nueva contraseña.');
});

// Only the date and main tab survive reload. Patient views stay in memory.
const chartOpeners=new Map();
const trail=[];
let position=-1, navigating=false;
function remember(){
  if(!token || !currentDate || navigating) return;
  const hours=!$('availability').hidden;
  const view={date:currentDate,hours,team:!$('accounts').hidden,
    booking:!bookingForm.hidden,chart:$('chart').hidden?null:selected?.id,
    past:!$('chart').hidden && !$('history').hidden};
  if(token===true) saveView({user:$('handle').textContent.slice(1),date:currentDate,hours});
  if(JSON.stringify(view)!==JSON.stringify(trail[position])){
    trail.splice(position+1);
    trail.push(view);
    if(trail.length>60) trail.shift();
    position=trail.length-1;
  }
  $('goBack').disabled=position<=0;
  $('goForward').disabled=position>=trail.length-1;
}
async function travel(step){
  const target=trail[position+step];
  if(!target) return;
  navigating=true;
  try {
    const same=target.date===currentDate;
    const chartId=$('chart').hidden?null:selected?.id;
    if(!same || target.chart!==chartId || target.booking!==!bookingForm.hidden){
      if(!await discard()) return;
      dirty=false;
      await day(target.date);
      if(target.chart && chartOpeners.has(target.chart)) await chartOpeners.get(target.chart)();
      if(target.booking && $('bookingHour').options.length>1) await $('newBooking').onclick();
    }
    if(!$('chart').hidden) historyView(target.past);
    tab(target.hours);
    if(target.team && $('accounts').hidden) showAccounts((await api('users')).users);
    if(!target.team && !$('accounts').hidden) closeTeam();
    position+=step;
    // A cancelled appointment may no longer exist.
    if(target.chart && $('chart').hidden){target.chart=null;target.past=false;}
    if(target.booking && bookingForm.hidden) target.booking=false;
  } finally { navigating=false; }
}
$('goBack').prepend(icon('left'));
$('goForward').append(icon('right'));
$('goBack').onclick=run(()=>travel(-1));
$('goForward').onclick=run(()=>travel(1));

async function restorePanel(){
  let saved;
  try { saved=JSON.parse(sessionStorage.getItem(viewKey)); } catch { return; }
  if(!saved?.user || !/^\d{4}-\d\d-\d\d$/.test(saved.date)) return;
  $('user').value=saved.user;
  $('access').hidden=true;
  let config;
  try {
    config=await api('resume');
  } catch {
    saveView(null);
    $('access').hidden=false;
    return;
  }
  await run(()=>enterPanel(config,null,saved))(new Event('resume'));
}
restorePanel();
