import {digest,newCredential,credentialValid,AccountSessions,mailEndpoint} from './account-sessions';
import {UnauthorizedException} from '@nestjs/common';
describe('FS37/38 credentials',()=>{
 it('requires HTTPS without embedded credentials or fragments for mail webhooks',()=>{
  expect(mailEndpoint('https://mail.example.test/send')).toBe(true);
  for(const value of [undefined,'http://mail.example.test','https://user:secret@mail.example.test','https://mail.example.test/#secret','invalid'])expect(mailEndpoint(value)).toBe(false);
 });
 it('invalidates only the failed delivery token and refuses webhook redirects',async()=>{
  const previousUrl=process.env.ACCOUNT_MAIL_WEBHOOK_URL,previousSecret=process.env.ACCOUNT_MAIL_WEBHOOK_SECRET;
  process.env.ACCOUNT_MAIL_WEBHOOK_URL='https://mail.example.test/send';process.env.ACCOUNT_MAIL_WEBHOOK_SECRET='x'.repeat(32);
  const txQuery=jest.fn().mockResolvedValue([]),cleanup=jest.fn().mockResolvedValue([]);
  const fetchMock=jest.spyOn(global,'fetch').mockResolvedValue({ok:false} as Response);
  const log=jest.spyOn(console,'warn').mockImplementation(()=>{});
  const service=new AccountSessions({transaction:(fn:any)=>fn({query:txQuery,getRepository:()=>({findOne:async()=>({id:1,email:'qa@example.test',authVersion:0})})}),query:cleanup} as any,{} as any);
  try{
   await service.request('qa@example.test','reset');
   const options=fetchMock.mock.calls[0][1]!;
   expect(options.redirect).toBe('error');
   const sent=JSON.parse(String(options.body));
   expect(cleanup).toHaveBeenCalledWith('DELETE FROM account_tokens WHERE hash=? AND purpose=?',[digest(sent.token),'reset']);
   expect(log).toHaveBeenCalledWith('Account mail delivery failed');
  }finally{
   fetchMock.mockRestore();log.mockRestore();
   if(previousUrl===undefined)delete process.env.ACCOUNT_MAIL_WEBHOOK_URL;else process.env.ACCOUNT_MAIL_WEBHOOK_URL=previousUrl;
   if(previousSecret===undefined)delete process.env.ACCOUNT_MAIL_WEBHOOK_SECRET;else process.env.ACCOUNT_MAIL_WEBHOOK_SECRET=previousSecret;
  }
 });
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
