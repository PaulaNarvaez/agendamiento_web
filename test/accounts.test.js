import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { accounts } from '../accounts.js';

test('códigos de la creadora, renovación, caducidad y revocación',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  const pool={query:(sql,args)=>args ? db.query(sql,args) : db.exec(sql)};
  const user='c.leiva', first='contraseña inicial ficticia', next='Prueba8!';
  const auth=await accounts(pool,first);
  const generate=async()=> (await db.query("SELECT public.codigo_agenda('c.leiva') AS code")).rows[0].code;
  const session=await auth.login(user,first);
  assert.ok(await auth.valid(user,session));
  const old=await generate();
  const code=await generate();
  assert.equal(await auth.reset(user,old,next),false);
  assert.equal(await auth.reset(user,code,'Prueba7'),false);
  assert.ok(await auth.reset(user,code,next));
  assert.equal(await auth.reset(user,code,first),false);
  assert.equal(await auth.valid(user,session),false);
  const restarted=await accounts(pool,first);
  assert.equal(await restarted.login(user,first),undefined);
  const renewed=await restarted.login(user,next);
  assert.ok(await restarted.valid(user,renewed));
  restarted.logout(renewed);
  assert.equal(await restarted.valid(user,renewed),false);
  const expired=await generate();
  await db.query("UPDATE camila_accounts SET expires_at=now()-interval '1 minute'");
  assert.equal(await auth.reset(user,expired,next),false);
  const blocked=await generate();
  for(let i=0;i<5;i++) await auth.reset(user,blocked==="AAAAAAAAAAAA"?'BBBBBBBBBBBB':'AAAAAAAAAAAA',next);
  assert.equal(await auth.reset(user,blocked,next),false);
});

test('migración de Camila, activación independiente y suspensión',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  const pool={query:(sql,args)=>args ? db.query(sql,args) : db.exec(sql)};
  const password='original-de-prueba';
  await accounts(pool,password);
  await db.query("UPDATE camila_accounts SET username='camila' WHERE username='c.leiva'");
  const auth=await accounts(pool,'otro-secreto');
  assert.deepEqual((await auth.list()).map(u=>u.username),['c.leiva','m.celis','p.narvaez']);
  assert.equal(await auth.login('camila',password),undefined);
  const session=await auth.login('c.leiva',password);
  assert.ok(session);
  assert.equal(await auth.valid('p.narvaez',session),false);
  for(const username of ['m.celis','p.narvaez']){
    assert.equal(await auth.login(username,password),undefined);
    const [{code}]=(await db.query('SELECT public.codigo_agenda($1) AS code',[username])).rows;
    assert.ok(await auth.reset(username,code,'Nueva-de-prueba'));
    const sid=await auth.login(username,'Nueva-de-prueba');
    assert.ok(await auth.valid(username,sid));
    assert.equal(await auth.valid('c.leiva',sid),false);
    assert.ok(await auth.valid('c.leiva',session));
    if(username==='m.celis'){
      assert.ok(await auth.setEnabled(username,false));
      assert.equal(await auth.valid(username,sid),false);
      assert.equal(await auth.login(username,'Nueva-de-prueba'),undefined);
      assert.ok(await auth.setEnabled(username,true));
      assert.equal(await auth.valid(username,sid),false);
    } else assert.equal(await auth.setEnabled(username,false),false);
  }
});
