import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const hash = (password,salt) => derive(password,salt,32,{N:131072,r:8,p:1,maxmem:160*1024*1024});
const lifetime = 15*60*1000;

const roles = new Map([
  ['p.narvaez','administrador'],
  ['c.leiva','psicologa'],
  ['m.celis','recepcionista'],
]);
export const roleFor = username => roles.get(username);

export async function accounts(pool,initialPassword) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public.camila_accounts (
      username text PRIMARY KEY, salt bytea NOT NULL, password_hash bytea NOT NULL,
      revision integer NOT NULL DEFAULT 1, reset_hash bytea, expires_at timestamptz,
      attempts integer NOT NULL DEFAULT 0
    );
    ALTER TABLE public.camila_accounts ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true;
    UPDATE public.camila_accounts SET username='c.leiva', revision=revision+1,
      reset_hash=NULL, expires_at=NULL WHERE username='camila';
    CREATE OR REPLACE FUNCTION public.codigo_agenda(usuario text)
    RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
    DECLARE codigo text := upper(left(replace(gen_random_uuid()::text,'-',''),12));
    BEGIN
      UPDATE public.camila_accounts SET reset_hash=sha256(convert_to(codigo,'UTF8')),
        expires_at=clock_timestamp()+interval '10 minutes', attempts=0
        WHERE username=usuario AND enabled;
      IF NOT FOUND THEN RAISE EXCEPTION 'Usuario desconocido'; END IF;
      RETURN codigo;
    END $$;
    REVOKE ALL ON FUNCTION public.codigo_agenda(text) FROM PUBLIC;`);
  const user='c.leiva';
  const exists = await pool.query('SELECT 1 FROM public.camila_accounts WHERE username=$1',[user]);
  if (!exists.rows.length) {
    const salt=randomBytes(16);
    await pool.query('INSERT INTO public.camila_accounts(username,salt,password_hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
      [user,salt,await hash(initialPassword,salt)]);
  }
  // New accounts have no usable password until activated with a one-time code.
  for (const username of ['p.narvaez','m.celis']) {
    await pool.query('INSERT INTO public.camila_accounts(username,salt,password_hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
      [username,randomBytes(16),randomBytes(32)]);
  }
  const sessions=new Map();
  return {
    async list() {
      const {rows}=await pool.query('SELECT username,enabled FROM public.camila_accounts WHERE username=ANY($1::text[]) ORDER BY username',[[...roles.keys()]]);
      return rows.map(row=>({...row,role:roleFor(row.username)}));
    },
    async setEnabled(username,enabled) {
      if(!roleFor(username) || roleFor(username)==='administrador' || typeof enabled!=='boolean') return false;
      const result=await pool.query(`UPDATE public.camila_accounts SET enabled=$2,
        revision=revision+1,reset_hash=NULL,expires_at=NULL WHERE username=$1 RETURNING username`,[username,enabled]);
      return result.rows.length===1;
    },
    async login(username,password) {
      if (!roleFor(username) || typeof password!=='string' || password.length>128) return;
      const {rows:[row]}=await pool.query('SELECT salt,password_hash,revision FROM public.camila_accounts WHERE enabled AND username=$1',[username]);
      if (!row || !timingSafeEqual(await hash(password,row.salt),row.password_hash)) return;
      const session=randomBytes(32).toString('hex');
      for(const [id,item] of sessions) if (item.until<=Date.now()) sessions.delete(id);
      sessions.set(session,{username,revision:row.revision,until:Date.now()+lifetime});
      return session;
    },
    async valid(username,session) {
      const item=sessions.get(session);
      if(!item || item.username!==username || item.until<=Date.now()) return false;
      const result=await pool.query('SELECT 1 FROM public.camila_accounts WHERE enabled AND username=$1 AND revision=$2',[username,item.revision]);
      if(!result.rows.length) return false;
      item.until=Date.now()+lifetime;
      return true;
    },
    logout(session) { sessions.delete(session); },
    async reset(username,code,password) {
      if (!roleFor(username) || typeof code!=='string' || !/^[A-F0-9]{12}$/.test(code) ||
          typeof password!=='string' || password.trim().length<8 || password.length>128) return false;
      const {rows:[row]}=await pool.query(`UPDATE public.camila_accounts SET attempts=attempts+1
        WHERE enabled AND username=$1 AND expires_at>clock_timestamp() AND attempts<5
        RETURNING reset_hash=sha256(convert_to($2::text,'UTF8')) AS matched`,[username,code]);
      if (!row?.matched) return false;
      const salt=randomBytes(16);
      const result=await pool.query(`UPDATE public.camila_accounts SET salt=$3,password_hash=$4,
        reset_hash=NULL,expires_at=NULL,revision=revision+1
        WHERE enabled AND username=$1 AND reset_hash=sha256(convert_to($2::text,'UTF8'))
        AND expires_at>clock_timestamp() RETURNING username`,[username,code,salt,await hash(password,salt)]);
      if(!result.rows.length) return false;
      for (const [id,item] of sessions) if(item.username===username) sessions.delete(id);
      return true;
    }
  };
}
