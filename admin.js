import { roleFor } from './accounts.js';
import { createHmac, createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto';
import { listSessions, getSession, cancelSession } from './reservations.js';
import { localDate, validDate, slotsFor, zone } from './scheduling.js';

const names = {'p.narvaez':'Paula Narváez','c.leiva':'Camila Leiva','m.celis':'Mauricio Celis'};
const clock = new Intl.DateTimeFormat('en-GB', {timeZone:zone,hour:'2-digit',minute:'2-digit'});
function patient(event) {
  const guests = event.attendees?.filter(a => !a.organizer && !a.resource);
  if (guests?.length !== 1 || !guests[0].email) return null;
  const email = guests[0].email.trim().toLowerCase();
  return {email, name: guests[0].displayName || email, id:event.id, etag:event.etag, start:event.start.dateTime};
}

export function createAdmin({db,pg,key,token,schedule,duration,google,calendar,available,enqueue,json,book}) {
  db?.exec(`CREATE TABLE IF NOT EXISTS hours(date TEXT, hour TEXT, enabled INTEGER, PRIMARY KEY(date,hour));
    CREATE TABLE IF NOT EXISTS charts(id BLOB PRIMARY KEY, data BLOB)`);
  if (db) {
    db.exec('CREATE TABLE IF NOT EXISTS metadata(name TEXT PRIMARY KEY, value BLOB)');
    const check = createHmac('sha256',key).update('admin-key-check').digest();
    db.prepare("INSERT OR IGNORE INTO metadata VALUES('key',?)").run(check);
    if (!check.equals(db.prepare("SELECT value FROM metadata WHERE name='key'").get().value))
      throw new Error('ADMIN_KEY no corresponde a esta base de datos.');
  }
  const changes = date => db?.prepare('SELECT hour,enabled FROM hours WHERE date=?').all(date) || [];
  async function plan(date) {
    const regular = schedule[new Date(date).getUTCDay()] || [];
    const hours = new Map(regular.map(hour => [hour,true]));
    for (const row of pg ? await pg.changes(date) : changes(date)) hours.set(row.hour, Boolean(row.enabled));
    return [...hours].sort().map(([hour,enabled]) => ({hour,enabled,extra:!regular.includes(hour)}));
  }
  function dates() {
    if (pg) return pg.dates(localDate());
    return db?.prepare('SELECT DISTINCT date FROM hours WHERE enabled=1 AND date>=? LIMIT 100').all(localDate()).map(r=>r.date) || [];
  }
  const limits=new Map();
  let hashing=false;
  async function handle(req,res,address) {
    const fail = (status,error) => json(res,status,{error});
    if (!/^[a-f0-9]{64}$/i.test(token || '') || !calendar) return fail(503,'Panel pendiente de configuración.');
    if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return fail(400,'Solicitud inválida.');
    req.setEncoding('utf8');
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 50000) return fail(413,'Texto demasiado largo.');
    }
    const input = JSON.parse(body);
    const {action,date,hour,enabled,id} = input;
    const ok = data => json(res,200,data);
    const invalid = () => fail(400,'Revisa los datos ingresados.');
    const config={today:localDate(),duration,readOnly:!db && !pg};
    const username=req.headers['x-admin-user'];
    if (action==='recoveryStatus') return ok({enabled:Boolean(pg?.accounts)});
    if (pg?.accounts) {
      if(req.headers['sec-fetch-site']==='cross-site') return fail(403,'Solicitud no permitida.');
      const account=pg.accounts;
      const cookieName='__Secure-agenda';
      const cookie=req.headers.cookie?.match(/(?:^|;\s*)__Secure-agenda=([a-f0-9]{64})(?:;|$)/)?.[1];
      const setSession=value=>res.setHeader('Set-Cookie',cookieName+'='+value+
        '; Path=/api/admin; HttpOnly; Secure; SameSite=Strict'+(value?'':'; Max-Age=0'));
      const role=roleFor(username);
      if (action==='login' || action==='reset') {
        const now=Date.now();
        for(const [ip,entry] of limits) if(entry.until<=now) limits.delete(ip);
        const entry=limits.get(address) || {count:0,until:now+600000};
        if (hashing || entry.count>=10) return fail(429,'Espera unos minutos antes de volver a intentar.');
        entry.count++;
        limits.set(address,entry);
        hashing=true;
        try {
          if(action==='reset') {
            if(!await account.reset(username,input.code,input.password)) return fail(400,'Revisa el usuario y el código. Si venció, solicita otro.');
            limits.delete(address);
            return ok({changed:true});
          }
          const session=await account.login(username,input.password);
          if(!session) return fail(401,'Usuario o contraseña incorrectos.');
          limits.delete(address);
          if(cookie) account.logout(cookie);
          setSession(session);
          return ok({...config,role,displayName:names[username]});
        } finally { hashing=false; }
      }
      const session=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] || cookie;
      if(action==='logout') {
        if(await account.valid(username,session)) {
          account.logout(session);
          if(cookie===session) setSession('');
        }
        return ok({});
      }
      if(!await account.valid(username,session)) return fail(401,'La sesión expiró. Vuelve a ingresar.');
      if (!role) return fail(403,'Acceso denegado.');
      if (action==='resume') return ok({...config,role,displayName:names[username]});
      if (action==='users' || action==='setEnabled') {
        if (role!=='administrador') return fail(403,'Solo administración puede gestionar cuentas.');
        if (action==='setEnabled' && !await account.setEnabled(input.target,enabled)) return invalid();
        return ok({users:(await account.list()).map(user=>({...user,displayName:names[user.username]}))});
      }
      if (role==='recepcionista' && !['day','book','cancel'].includes(action))
        return fail(403,'Recepción solo puede gestionar citas.');
    } else {
      if(action==='reset') return fail(503,'La recuperación se habilitará al conectar Neon.');
      const supplied=action==='login' && typeof input.password==='string' ? 'Bearer '+input.password : req.headers.authorization;
      const auth=Buffer.from(supplied || '');
      const expected=Buffer.from('Bearer '+token);
      if(username!=='camila' || auth.length!==expected.length || !timingSafeEqual(auth,expected)) return fail(401,'Usuario o contraseña incorrectos.');
      if(action==='login') return ok(config);
    }
    if (!db && !pg && action !== 'day') return fail(403,'Agenda en modo consulta.');
    if (action === 'cancel') {
      if (typeof id !== 'string' || !input.etag || !input.start || !input.email) return invalid();
      return enqueue(async () => {
        try {
          const event = await getSession(google,calendar,id);
          const person = patient(event);
          if (!person || person.email !== input.email || person.etag !== input.etag ||
              Date.parse(person.start) !== Date.parse(input.start) || !(Date.parse(person.start) > Date.now()))
            return fail(409,'La cita cambió o ya comenzó. Actualiza la agenda antes de continuar.');
          await cancelSession(google,calendar,event);
          return ok({cancelled:true});
        } catch {
          return fail(503,'No se pudo confirmar la cancelación. Revisa Google Calendar antes de volver a intentarlo.');
        }
      });
    }
    if (action === 'book') {
      const {name,email,consent} = input;
      try {
        return await book({name,email,date,hour,consent,mode:'online'},res);
      } catch (error) {
        if (error.reservationNeedsReview) return ok({review:true});
        return fail(503,'No se pudo confirmar la cita. Revisa Google Calendar antes de volver a agendar.');
      }
    }
    if (action === 'day' || action === 'hour' || action === 'deleteHour') {
      if (typeof date !== 'string' || !validDate(date)) return invalid();
      if (action === 'day') {
        const next = new Date(Date.parse(date)+86400000).toISOString().slice(0,10);
        const events = await listSessions(google,calendar,date,next);
        const free = await available(date);
        return ok({events:events.map(patient).filter(Boolean), hours:await plan(date), free:free.map(s=>s.hour)});
      }
      if ((action==='hour' && typeof enabled !== 'boolean') || typeof hour !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hour)
          || date < localDate() || Date.parse(date)>Date.now()+89*86400000) return invalid();
      return enqueue(async () => {
        const minutes = h => Number(h.slice(0,2))*60 + Number(h.slice(3));
        const slot = slotsFor(date,[hour],duration)[0];
        if (!slot || clock.format(new Date(slot.start)) !== hour || minutes(hour)+duration>1440) return invalid();
        if (action==='deleteHour') {
          const target=(await plan(date)).find(s=>s.hour===hour && s.extra);
          if (!target) return fail(409,'Solo puedes eliminar horas adicionales de esta fecha.');
          if (target.enabled && !(await available(date,[hour])).length)
            return fail(409,'La hora ya está ocupada. No se modificó ninguna cita.');
          if (pg) await pg.deleteHour(date,hour);
          else db.prepare('DELETE FROM hours WHERE date=? AND hour=?').run(date,hour);
          return ok({});
        }
        if (enabled) {
          if ((await plan(date)).some(s=>s.enabled && s.hour!==hour && Math.abs(minutes(s.hour)-minutes(hour))<duration))
            return fail(409,'Se superpone con otra hora habilitada.');
          if (!(await available(date,[hour])).length) return fail(409,'Google Calendar indica que esa hora está ocupada.');
        }
        if (pg) await pg.setHour(date,hour,enabled);
        else db.prepare('INSERT OR REPLACE INTO hours VALUES(?,?,?)').run(date,hour,Number(enabled));
        return ok({});
      });
    }
    if (!['chart','save'].includes(action) || typeof id !== 'string') return invalid();
    const person = patient(await getSession(google,calendar,id));
    if (!person || person.email !== input.email) return fail(409,'La reserva cambió. Recarga la agenda.');
    const index = createHmac('sha256',key).update('patient:'+person.email).digest();
    const row = pg ? await pg.load(index) : db.prepare('SELECT data FROM charts WHERE id=?').get(index);
    let chart = {version:0,reason:'',summary:'',sessions:[]};
    if (row) {
      const data = Buffer.from(row.data);
      const decipher = createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
      decipher.setAAD(index);
      decipher.setAuthTag(data.subarray(12,28));
      chart = JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString());
    }
    if (action === 'save') {
      const {reason,summary,note,number,version} = input;
      if (version !== chart.version) return fail(409,'La ficha cambió. Vuelve a abrirla antes de guardar.');
      if (![reason,summary,note].every(v=>typeof v==='string' && v.length<=10000)
          || !Number.isInteger(number) || number<1 || number>9999) return invalid();
      const sessions = chart.sessions.filter(s=>s.id!==id);
      if (sessions.some(s=>s.number===number)) return fail(409,'Ya hay otra sesión con ese número.');
      sessions.push({id,start:person.start,number,note});
      chart = {version:version+1,reason,summary,sessions:sessions.sort((a,b)=>a.number-b.number)};
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm',key,iv);
      cipher.setAAD(index);
      const payload = Buffer.concat([cipher.update(JSON.stringify(chart)),cipher.final()]);
      const encrypted=Buffer.concat([iv,cipher.getAuthTag(),payload]);
      if (pg) {
        if (!await pg.save(index,encrypted,row?.data)) return fail(409,'La ficha cambió. Vuelve a abrirla.');
      } else db.prepare('INSERT OR REPLACE INTO charts VALUES(?,?)').run(index,encrypted);
    }
    return ok(chart);
  }
  return {plan,dates,handle};
}
