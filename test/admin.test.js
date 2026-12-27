import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { createAdmin } from '../admin.js';
import { localDate } from '../scheduling.js';

function setup(t,readonly=false) {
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
    json:(_,status,body)=>({status,body})};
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
