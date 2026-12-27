const $ = id => document.getElementById(id);
let readOnly, token, selected, version, today, dirty=false, timer, currentDate;
const stamp = start => new Date(start).toLocaleString('es-CL',{timeZone:'America/Santiago',dateStyle:'medium',timeStyle:'short'});
const message = text => $('status').textContent = text;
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
$('exit').onclick = () => {if(discard()) lock()};
$('chart').oninput = () => dirty=true;
function discard(){return !dirty || confirm('¿Descartar los cambios sin guardar?')}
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
    message('Procesando…');
    try { await task(); if($('status').textContent==='Procesando…') message(''); }
    catch(error){ message(error.message || 'No se pudo conectar.'); }
    finally { $('recovery').inert=$('desk').inert=$('login').inert=false; }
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
  if(!date || !discard()){ $('date').value=currentDate; return; }
  currentDate=$('date').value=date;
  dirty=false;
  $('chart').hidden=true;
  $('empty').hidden=false;
  $('events').replaceChildren();
  $('hours').replaceChildren();
  $('add').hidden=true;
  const {events,hours,free}=await api('day',{date});
  if(!events.length) $('events').textContent='Sin citas individuales de la web.';
  for(const person of events) {
    const button=node('button',stamp(person.start)+'\n'+person.name+' · '+person.email);
    if(readOnly) { $('events').append(node('p',button.textContent)); continue; }
    button.onclick=run(async()=>{
      if(!discard()) return;
      const chart=await api('chart',{id:person.id,email:person.email});
      selected=person;
      for(const item of $('events').children) item.setAttribute('aria-pressed',item===button);
      render(chart);
      $('chart').parentElement.scrollIntoView({block:'nearest'});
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
  if(!result.enabled) return message('La recuperación de contraseña estará disponible cuando se conecte Neon. Contacta a la creadora de la agenda.');
  $('token').value='';
  $('account').value=$('user').value;
  $('login').hidden=true;
  $('recovery').hidden=false;
});
$('back').onclick=showLogin;
$('recovery').onsubmit=run(async()=>{
  const password=$('password').value;
  if(password.trim().length<15) return message('Usa al menos 15 caracteres sin contar espacios al inicio o al final.');
  if(password!==$('confirm').value) return message('Las contraseñas no coinciden.');
  await api('reset',{code:$('code').value.trim().toUpperCase(),password});
  $('user').value=$('account').value;
  showLogin();
  message('Contraseña actualizada. Ingresa con tu nueva contraseña.');
});
