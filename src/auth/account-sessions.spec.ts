import {digest,newCredential,credentialValid,AccountSessions} from './account-sessions';
import {UnauthorizedException} from '@nestjs/common';
describe('FS37/38 credentials',()=>{
 it('uses unpredictable fixed-size tokens and never stores plaintext as a digest',()=>{
  const a=newCredential(),b=newCredential();expect(a).not.toBe(b);expect(credentialValid(a)).toBe(true);expect(digest(a)).not.toBe(a);expect(digest(a)).toHaveLength(64);
  expect(credentialValid('x'.repeat(64))).toBe(false);expect(credentialValid('')).toBe(false);
 });
 it('rejects malformed refresh before querying database',async()=>{
  const transaction=jest.fn();const service=new AccountSessions({transaction} as any,{} as any);
  await expect(service.rotate('invalid')).rejects.toBeInstanceOf(UnauthorizedException);expect(transaction).not.toHaveBeenCalled();
 });
 it('rejects absent refresh credential without issuing access token',async()=>{
  const query=jest.fn().mockResolvedValue([]),sign=jest.fn(),service=new AccountSessions({transaction:(fn:any)=>fn({query})} as any,{sign} as any);
  await expect(service.rotate(newCredential())).rejects.toBeInstanceOf(UnauthorizedException);expect(sign).not.toHaveBeenCalled();
 });
 it('session check binds identity and authentication version',async()=>{
  const query=jest.fn().mockResolvedValue([]),service=new AccountSessions({query} as any,{} as any);
  expect(await service.active({id:2,authVersion:3} as any,'session')).toBe(false);expect(query.mock.calls[0][1]).toEqual(['session',2,3]);
 });
 it('rejects a MySQL string zero as expired, even though it is truthy in JavaScript',async()=>{
  const query=jest.fn().mockResolvedValueOnce([{userId:1}]).mockResolvedValueOnce([{id:'s',version:0,revoked:null,used:null,valid:'0'}]);
  const service=new AccountSessions({transaction:(fn:any)=>fn({query,getRepository:()=>({findOne:async()=>({id:1,authVersion:0})})})} as any,{} as any);
  await expect(service.rotate(newCredential())).rejects.toBeInstanceOf(UnauthorizedException);
  expect(query).toHaveBeenCalledTimes(2);
 });
});
