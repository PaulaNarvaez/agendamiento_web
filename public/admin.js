const $ = id => document.getElementById(id);
let readOnly, token, selected, version, today, dirty=false, timer, currentDate;
const stamp = start => new Date(start).toLocaleString('es-CL',{timeZone:'America/Santiago',dateStyle:'medium',timeStyle:'short'});
let noticeTimer;
function message(text) {
  clearTimeout(noticeTimer);
  $('status').textContent=text;
  $('status').hidden=!text;
  if(text && text!=='Procesando…') noticeTimer=setTimeout(()=>message(''),2400);
}
function popup(text,confirming=false) {
  message('');
  const dialog=$('notice');
  $('noticeText').textContent=text;
  $('accept').textContent=confirming?'Descartar':'Entendido';
  $('cancel').hidden=!confirming;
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
function lock() {
  if(token) api('logout').catch(()=>{});
  token = '';
  $('chart').reset();
  $('desk').remove();
  location.replace('/admin');
}
function resetTimer() {
  clearTimeout(timer);
  if (token) timer = setTimeout(lock,15*60000);
}
for (const event of ['keydown','pointerdown']) document.addEventListener(event,resetTimer);
window.addEventListener('pageshow',e=>{if(e.persisted) lock()});
window.addEventListener('beforeunload',e=>{if(token && dirty) e.preventDefault()});
$('exit').onclick = async () => {if(await discard()) lock()};
$('chart').oninput = () => dirty=true;
function discard(){return !dirty || popup('¿Descartar los cambios sin guardar?',true)}
async function api(action,fields={}) {
  const response=await fetch('/api/admin',{method:'POST',keepalive:action==='logout',headers:{...(token?{Authorization:'Bearer '+token}:{}),'X-Admin-User':$(action==='reset'?'account':'user').value.trim().toLowerCase(),'Content-Type':'application/json'},body:JSON.stringify({action,...fields})});
  const result=await response.json();
  if(!response.ok) throw new Error(result.error);
  return result;
}
function run(task) {
  return async event => {
    event.preventDefault();
    $('recovery').inert=$('desk').inert=$('login').inert=true;
    const pending=setTimeout(()=>{ if(!$('notice').open) message('Procesando…'); },400);
    try { await task(); if($('status').textContent==='Procesando…') message(''); }
    catch(error){ clearTimeout(pending); await popup(error.message || 'No se pudo conectar.'); }
    finally { clearTimeout(pending); $('recovery').inert=$('desk').inert=$('login').inert=false; }
  };
}
function node(tag,text) {
  const element=document.createElement(tag);
  element.textContent=text;
  return element;
}
$('login').onsubmit=run(async()=>{
  const password=$('token').value;
  const config=await api('login',{password});
  token=config.session || password;
  $('token').value='';
  $('access').hidden=$('home').hidden=true;
  $('tabs').hidden=false;
  $('login').hidden=true;
  $('desk').hidden=$('exit').hidden=false;
  resetTimer();
  today=config.today;
  $('duration').textContent=config.duration+' min por sesión. Los cambios afectan solo esta fecha y no cancelan citas.';
  readOnly=config.readOnly;
  if(readOnly) {
    $('empty').textContent='Modo consulta. Las fichas y los cambios de horario se habilitarán al conectar el almacenamiento permanente.';
    $('duration').textContent=config.duration+' min por sesión · Solo lectura';
  }
  await day(today);
});
async function day(date) {
  if(!date || !(await discard())){ $('date').value=currentDate; return; }
  currentDate=$('date').value=date;
  week(date);
  $('count').textContent='…';
  dirty=false;
  $('chart').hidden=true;
  $('empty').hidden=false;
  $('record').hidden=!$('availability').hidden;
  $('events').replaceChildren();
  $('hours').replaceChildren();
  $('add').hidden=true;
  const {events,hours,free}=await api('day',{date});
  $('count').textContent=events.length;
  if(!events.length) $('events').textContent='Sin citas individuales de la web.';
  for(const person of events) {
    const button=node('button',stamp(person.start)+'\n'+person.name+' · '+person.email);
    if(readOnly) { $('events').append(node('p',button.textContent)); continue; }
    const hour=new Date(person.start).toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Santiago'});
    button.replaceChildren(node('time',hour),node('strong',person.name),node('span',person.email));
    button.onclick=run(async()=>{
      if(!(await discard())) return;
      const chart=await api('chart',{id:person.id,email:person.email});
      selected=person;
      for(const item of $('events').children) item.setAttribute('aria-pressed',item===button);
      render(chart);
      if(matchMedia('(max-width:800px)').matches) $('record').scrollIntoView({block:'start'});
    });
    $('events').append(button);
  }
  $('add').hidden=readOnly || date<today || Date.parse(date)>Date.parse(today)+89*86400000;
  for(const {hour,enabled} of hours) {
    const row=node('div',hour);
    row.className='row';
    if($('add').hidden || (enabled && !free.includes(hour))) row.append(node('span',enabled?(free.includes(hour)?'Disponible':'Ocupada o pasada'):'Bloqueada'));
    else {
      const button=node('button',enabled?'Bloquear':'Habilitar');
      button.onclick=run(()=>change(hour,!enabled));
      row.append(button);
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
  $('name').textContent=selected.name;
  $('contact').textContent=selected.email;
  $('appointment').textContent=stamp(selected.start);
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
