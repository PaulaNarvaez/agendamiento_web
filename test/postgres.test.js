import test from 'node:test';
import assert from 'node:assert/strict';
import { neonUrl, databaseDiagnostic } from '../postgres.js';

test('acepta formatos de conexión de Neon y descarta opciones externas de TLS',()=>{
  const base='postgresql://user:example@ep-test-pooler.us-east-2.aws.neon.tech/neondb';
  for(const input of [base, "psql '"+base+"?sslmode=require'", 'DATABASE_URL="'+base+'"',base+'?sslmode=disable']) {
    assert.equal(neonUrl(input),base);
  }
  assert.throws(()=>neonUrl('postgres://user@example.org/db'));
  assert.throws(()=>neonUrl('postgres://user@ep-test.neon.tech/db'));
});
test('los diagnósticos no revelan datos de conexión',()=>{
  assert.equal(databaseDiagnostic({code:'28P01',message:'secret'}),'28P01');
  assert.equal(databaseDiagnostic({message:'secret',code:'secret'}),'UNKNOWN');
  assert.equal(databaseDiagnostic({message:'unsupported startup parameter: statement_timeout'}),'POOL_PARAMETER');
});
