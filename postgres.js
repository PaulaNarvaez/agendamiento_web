import { accounts } from './accounts.js';
import { Pool } from 'pg';
import { createHmac } from 'node:crypto';

export async function openPostgres(url,key,initialPassword) {
  const uri = new URL(url);
  if (!uri.hostname.endsWith('.neon.tech') || !['postgresql:', 'postgres:'].includes(uri.protocol)) throw Error('Se requiere una URL de Neon.');
  uri.search = '';
  const pool = new Pool({connectionString:uri.href,ssl:{rejectUnauthorized:true},max:4,
    connectionTimeoutMillis:12000,statement_timeout:12000,enableChannelBinding:true});
  pool.on('error',()=>console.error('Conexión de agenda interrumpida.'));
  await pool.query(`
    CREATE TABLE IF NOT EXISTS camila_metadata (name text primary key, value bytea not null);
    CREATE TABLE IF NOT EXISTS camila_hours (date text, hour text, enabled boolean not null, primary key(date,hour));
    CREATE TABLE IF NOT EXISTS camila_charts (id bytea primary key, data bytea not null);`);
  const check=createHmac('sha256',key).update('admin-key-check').digest();
  await pool.query("INSERT INTO camila_metadata VALUES ('key',$1) ON CONFLICT DO NOTHING",[check]);
  const result=await pool.query("SELECT value FROM camila_metadata WHERE name='key'");
  if (!check.equals(result.rows[0].value)) throw Error('La clave de fichas no corresponde.');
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
