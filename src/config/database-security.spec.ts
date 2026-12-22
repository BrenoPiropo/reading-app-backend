import {databaseSecurity} from './database-security';
describe('MySQL connection safety',()=>{
 it('allows key retrieval only on local development loopback',()=>{
  expect(databaseSecurity('127.0.0.1','development')).toEqual({extra:{allowPublicKeyRetrieval:true}});
  expect(databaseSecurity('db.internal','development')).toEqual({});
  expect(databaseSecurity('127.0.0.1','production')).toEqual({});
  expect(()=>databaseSecurity('db.internal','staging')).toThrow('DB_TLS_CA');
 });
});
