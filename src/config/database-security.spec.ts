import {databaseSecurity} from './database-security';
import {join} from 'node:path';
describe('MySQL connection safety',()=>{
 it('requires both CA and server identity verification when TLS is configured',()=>{
  const file=join(__dirname,'database-security.spec.ts');
  expect(databaseSecurity('db.internal','staging',file)).toMatchObject({ssl:{rejectUnauthorized:true,verifyIdentity:true}});
 });
 it('allows key retrieval only on local development loopback',()=>{
  expect(databaseSecurity('127.0.0.1','development')).toEqual({extra:{allowPublicKeyRetrieval:true}});
  expect(databaseSecurity('db.internal','development')).toEqual({});
  expect(databaseSecurity('127.0.0.1','production')).toEqual({});
  expect(()=>databaseSecurity('db.internal','staging')).toThrow('DB_TLS_CA');
 });
});
