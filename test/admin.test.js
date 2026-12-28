import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { createAdmin } from '../admin.js';
import { localDate } from '../scheduling.js';

function setup(t,readonly=false,overrides={}) {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const token = randomBytes(32).toString('hex');
  const email = 'persona@example.org';
  const google = async path => ({
    id:path.split('/').at(-1), etag:'1', summary:'Sesión online · Camila Leiva, psicóloga',
    start:{dateTime:'2026-02-02T15:00:00Z'}, end:{dateTime:'2026-02-02T15:55:00Z'},
    attendees:[{email}],
  });
  const options = {db,token,key:randomBytes(32),schedule:{},duration:55,google,calendar:'test',
    available:async(date,[hour])=>hour==='12:00'?[]:[{hour}],enqueue:fn=>fn(),
    json:(_,status,body)=>({status,body}), ...overrides};
  const admin = createAdmin(readonly ? {...options,db:undefined} : options);
  function send(input,secret=token) {
    const req = Readable.from([JSON.stringify({email,...input})]);
    req.headers = {'x-admin-user':'camila',authorization:'Bearer '+secret,'content-type':'application/json'};
    req.method = 'POST';
    return admin.handle(req,{});
  }
  return {db,admin,send,options};
}

test('ficha privada, cifrada, con historial y control de ediciones simultáneas',async t=>{
  const {db,send,options}=setup(t);
  const input={action:'save',id:'abc',number:1,version:0,reason:'motivo',summary:'resumen',note:'nota confidencial'};
  assert.equal((await send(input,'incorrecto')).status,401);
  assert.equal((await send(input)).status,200);
  assert.equal((await send(input)).status,409);
  assert.equal((await send({...input,id:'def',version:1})).status,409);
  assert.equal((await send({...input,id:'def',version:1,number:2})).body.sessions.length,2);
  const result=await send({action:'chart',id:'abc'});
  assert.equal(result.body.sessions[0].note,input.note);
  assert.equal((await send({action:'chart',id:'abc',email:'otro@example.org'})).status,409);
  assert.ok(!Buffer.from(db.prepare('SELECT data FROM charts').get().data).includes(input.note));
  assert.throws(()=>createAdmin({...options,key:randomBytes(32)}),/ADMIN_KEY/);
});

test('habilitar y bloquear una fecha especial respeta Google y evita superposiciones',async t=>{
  const {admin,send}=setup(t);
  const date=localDate(new Date(Date.now()+86400000));
  const input={action:'hour',date,hour:'10:00',enabled:true};
  assert.equal((await send(input)).status,200);
  assert.deepEqual(admin.dates(),[date]);
  assert.equal((await send({...input,hour:'10:30'})).status,409);
  assert.equal((await send({...input,hour:'12:00'})).status,409);
  assert.equal((await send({...input,enabled:false})).status,200);
  assert.deepEqual(admin.dates(),[]);
  assert.equal((await admin.plan(date))[0].enabled,false);
});

test('sin almacenamiento permanente permite entrar y rechaza toda escritura',async t=>{
  const {send}=setup(t,true);
  assert.equal((await send({action:'login'})).body.readOnly,true);
  for (const action of ['save','chart','hour']) assert.equal((await send({action})).status,403);
});

test('eliminar horas extra habilitadas y bloqueadas conserva la pauta, citas y otras fechas',async t=>{
  const {admin,send,options,db}=setup(t);
  const date=localDate(new Date(Date.now()+86400000));
  const other=localDate(new Date(Date.now()+172800000));
  options.schedule[new Date(date).getUTCDay()]=['09:00'];
  const input={date,hour:'12:40',action:'hour',enabled:true};
  const remove={date,hour:'12:40',action:'deleteHour'};
  await send({...input,date:other});
  for(const enabled of [true,false]){
    assert.equal((await send({...input,enabled})).status,200);
    assert.equal((await admin.plan(date))[1].extra,true);
    assert.equal((await send(remove)).status,200);
    assert.deepEqual(await admin.plan(date),[{hour:'09:00',enabled:true,extra:false}]);
    assert.deepEqual(admin.dates(),[other]);
  }
  assert.equal((await send({...remove,hour:'09:00'})).status,409);
  db.prepare('INSERT INTO hours VALUES(?,?,1)').run(date,'12:00');
  assert.equal((await send({...remove,hour:'12:00'})).status,409);
  assert.equal((await admin.plan(date)).length,2);
});

test('solo una sesión profesional con escritura puede agendar y cancelar',async t=>{
  const {send}=setup(t,false,{book:input=>input});
  const view=setup(t,true);
  for(const action of ['book','cancel']){
    assert.equal((await send({action},'incorrecto')).status,401);
    assert.equal((await view.send({action})).status,403);
  }
  assert.deepEqual(await send({action:'book',name:'Paciente',date:localDate(),hour:'11:00',consent:true}),
    {name:'Paciente',date:localDate(),hour:'11:00',consent:true,email:'persona@example.org',mode:'online'});
});

test('cancelar verifica versión, hora y paciente y notifica por Google Calendar',async t=>{
  const start=new Date(Date.now()+86400000).toISOString();
  const request={action:'cancel',id:'cita',start,etag:'v1'};
  const calls=[];
  const {send}=setup(t,false,{google:async(path,opts)=>{
    if(opts?.method==='DELETE') return calls.push({path,opts});
    return {id:'cita',etag:'v1',summary:'Sesión online · Camila Leiva, psicóloga',start:{dateTime:start},
      end:{dateTime:new Date(Date.parse(start)+3600000).toISOString()},attendees:[{email:'persona@example.org'}]};
  }});
  for(const change of [{etag:'v2'},{email:'otro@example.org'},{start:'2020-01-01'}])
    assert.equal((await send({...request,...change})).status,409);
  assert.equal(calls.length,0);
  assert.equal((await send(request)).body.cancelled,true);
  assert.deepEqual(calls,[{path:'calendars/test/events/cita?sendUpdates=all',opts:{method:'DELETE',headers:{'If-Match':'v1'}}}]);
});

test('recepción solo gestiona citas y únicamente Paula administra cuentas',async t=>{
  const pg={accounts:{valid:async()=>true,list:async()=>[]}};
  const {admin}=setup(t,false,{pg,book:()=>({status:201})});
  async function call(user,action){
    const req=Readable.from([JSON.stringify({action})]);
    req.headers={'x-admin-user':user,authorization:'Bearer '+'a'.repeat(64),'content-type':'application/json'};
    req.method='POST';
    return admin.handle(req,{});
  }
  for(const action of ['chart','save','hour','deleteHour','users','setEnabled'])
    assert.equal((await call('m.celis',action)).status,403);
  assert.equal((await call('m.celis','book')).status,201);
  assert.equal((await call('c.leiva','users')).status,403);
  assert.equal((await call('p.narvaez','users')).status,200);
});

test('la sesión se recupera por cookie segura y se invalida al salir',async t=>{
  const sid='c'.repeat(64);
  let active=true,cookie;
  const pg={accounts:{login:async()=>sid,valid:async(user,id)=>active && user==='m.celis' && id===sid,
    logout:()=>{active=false}}};
  const {admin}=setup(t,false,{pg});
  async function call(action,user='m.celis'){
    const req=Readable.from([JSON.stringify({action})]);
    req.headers={'x-admin-user':user,'content-type':'application/json',cookie};
    req.method='POST';
    return admin.handle(req,{setHeader(_,value){cookie=value}});
  }
  assert.equal((await call('resume')).status,401);
  const login=await call('login');
  assert.equal(login.body.session,undefined);
  assert.match(cookie,/HttpOnly; Secure; SameSite=Strict/);
  const old=cookie;
  assert.equal((await call('resume')).body.role,'recepcionista');
  assert.equal((await call('resume','p.narvaez')).status,401);
  await call('logout');
  assert.match(cookie,/Max-Age=0/);
  cookie=old;
  assert.equal((await call('resume')).status,401);
});
