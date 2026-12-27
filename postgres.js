import { accounts } from './accounts.js';
import { Pool } from 'pg';
import { createHmac } from 'node:crypto';

export function neonUrl(value) {
  const raw=value.trim().replace(/^(?:psql\s+|(?:ADMIN_DATABASE_URL|DATABASE_URL)\s*=\s*)/i,'').replace(/^(['"])(.*)\1$/,'$2');
  const uri = new URL(raw);
  if (!uri.hostname.endsWith('.neon.tech') || !['postgresql:', 'postgres:'].includes(uri.protocol)) throw Object.assign(Error(),{code:'ERR_INVALID_URL'});
  uri.search = '';
  if(!uri.username || !uri.password || uri.pathname.length<2) throw Object.assign(Error(),{code:'INCOMPLETE_URL'});
  return uri.href;
}

// No incluir nunca el mensaje del controlador: puede contener la URL o credenciales.
export function databaseDiagnostic(error) {
  const code=error?.code;
  if (['ERR_INVALID_URL','INCOMPLETE_URL','KEY_MISMATCH','ENOTFOUND','ECONNREFUSED','ETIMEDOUT',
    'ECONNRESET','EAI_AGAIN','ERR_TLS_CERT_ALTNAME_INVALID','UNABLE_TO_VERIFY_LEAF_SIGNATURE',
    'SELF_SIGNED_CERT_IN_CHAIN','ERR_CRYPTO_INVALID_SCRYPT_PARAMS'].includes(code) || /^[0-9][0-9A-Z]{4}$/.test(code)) return code;
  const msg=error?.message || '';
  if (/password authentication|authentication failed/i.test(msg)) return 'AUTH';
  if (/unsupported startup parameter/i.test(msg)) return "POOL_PARAMETER";
  if (/timeout|timed out/i.test(msg)) return 'TIMEOUT';
  if (/channel binding/i.test(msg)) return 'CHANNEL_BINDING';
  if (/endpoint/i.test(msg)) return 'ENDPOINT';
  return 'UNKNOWN';
}

export async function openPostgres(url,key,initialPassword) {
  const pool = new Pool({connectionString:neonUrl(url),ssl:{rejectUnauthorized:true},max:4,
    connectionTimeoutMillis:15000,query_timeout:20000,enableChannelBinding:true});
  pool.on('error',()=>console.error('Conexión de agenda interrumpida.'));
  await pool.query(`
    CREATE TABLE IF NOT EXISTS camila_metadata (name text primary key, value bytea not null);
    CREATE TABLE IF NOT EXISTS camila_hours (date text, hour text, enabled boolean not null, primary key(date,hour));
    CREATE TABLE IF NOT EXISTS camila_charts (id bytea primary key, data bytea not null);`);
  const check=createHmac('sha256',key).update('admin-key-check').digest();
  await pool.query("INSERT INTO camila_metadata VALUES ('key',$1) ON CONFLICT DO NOTHING",[check]);
  const result=await pool.query("SELECT value FROM camila_metadata WHERE name='key'");
  if (!check.equals(result.rows[0].value)) throw Object.assign(Error(),{code:'KEY_MISMATCH'});
  return {...chartStore(pool),accounts:await accounts(pool,initialPassword)};
}

export function chartStore(pool) {
  return {
    async changes(date) {
      return (await pool.query('SELECT hour,enabled FROM camila_hours WHERE date=$1',[date])).rows;
    },
    async dates(today) {
      return (await pool.query('SELECT DISTINCT date FROM camila_hours WHERE enabled AND date >= $1 ORDER BY date LIMIT 100',[today])).rows.map(r=>r.date);
    },
    async deleteHour(date,hour) {
      await pool.query('DELETE FROM camila_hours WHERE date=$1 AND hour=$2',[date,hour]);
    },
    async setHour(date,hour,enabled) {
      await pool.query('INSERT INTO camila_hours VALUES ($1,$2,$3) ON CONFLICT(date,hour) DO UPDATE SET enabled=EXCLUDED.enabled',[date,hour,enabled]);
    },
    async load(id) {
      return (await pool.query('SELECT data FROM camila_charts WHERE id=$1',[id])).rows[0];
    },
    async save(id,data,previous) {
      const result=previous
        ? await pool.query('UPDATE camila_charts SET data=$2 WHERE id=$1 AND data=$3',[id,data,previous])
        : await pool.query('INSERT INTO camila_charts VALUES ($1,$2) ON CONFLICT DO NOTHING',[id,data]);
      return result.rowCount===1;
    }
  };
}
