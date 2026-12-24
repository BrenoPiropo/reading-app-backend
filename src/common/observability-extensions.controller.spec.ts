import {BadRequestException,NotFoundException,UnauthorizedException} from '@nestjs/common';
import {DataSource} from 'typeorm';
import {parseMobileEvent,reportWindow,ObservabilityExtensionsController,collectPersisted} from './observability-extensions.controller';
import {ObservabilityController} from './observability.controller';
const event={id:'aa11bb22-cc33-4d44-8e55-ff6677889900',kind:'screen_ready',screen:'home',durationMs:42};
describe('extended observability',()=>{
 const original={...process.env};
 afterEach(()=>{process.env={...original};});
 it('accepts only coarse allowlisted diagnostics',()=>{
  expect(parseMobileEvent(event)).toEqual(event);
  for(const bad of [{...event,email:'x'},{...event,screen:'/user/3'},{...event,durationMs:999999},{...event,id:'private'},{...event,kind:'js_fatal'}])expect(()=>parseMobileEvent(bad)).toThrow(BadRequestException);
 });
 it('validates explicit report periods',()=>{expect(reportWindow('168')).toBe(168);expect(()=>reportWindow('999')).toThrow(BadRequestException);});
 it('protects reads and disables writes by default',async()=>{
  const query=jest.fn();const c=new ObservabilityExtensionsController({query} as unknown as DataSource);
  process.env.OBSERVABILITY_ENABLED='false';await expect(c.history()).rejects.toThrow(NotFoundException);await expect(c.mobile(event)).rejects.toThrow(NotFoundException);
  process.env.OBSERVABILITY_ENABLED='true';process.env.OBSERVABILITY_READ_TOKEN='a'.repeat(64);await expect(c.product('Bearer wrong')).rejects.toThrow(UnauthorizedException);expect(query).not.toHaveBeenCalled();
 });
 it('persists only validated events without account identifiers and deduplicates retries',async()=>{
  Object.assign(process.env,{OBSERVABILITY_ENABLED:'true',OBSERVABILITY_MOBILE_ENABLED:'true',OBSERVABILITY_PERSIST_ENABLED:'true'});
  const query=jest.fn().mockResolvedValue({});const c=new ObservabilityExtensionsController({query} as unknown as DataSource);
  await expect(c.mobile(event)).resolves.toEqual({accepted:true});expect(query.mock.calls[0][0]).toContain('ON DUPLICATE KEY');expect(query.mock.calls[0][1]).toEqual([event.id,event.kind,event.screen,42]);
 });
 it('collects a bounded history independently of UI without saving personal identifiers',async()=>{
  Object.assign(process.env,{OBSERVABILITY_ENABLED:'true',OBSERVABILITY_PERSIST_ENABLED:'true',OBSERVABILITY_EMAIL_ENABLED:'false'});
  const query=jest.fn().mockResolvedValue({});const c={snapshot:jest.fn().mockResolvedValue({at:new Date().toISOString(),ready:true,metrics:{requests:5,errors5xx:0,p95Ms:50},resources:{rssMb:50},counts:null,errors:[],alerts:[]})};
  await collectPersisted({query} as unknown as DataSource,c as unknown as ObservabilityController);
  const saved=JSON.parse(query.mock.calls[0][1][0]);expect(saved.requests).toBe(5);expect(saved.users).toBeNull();expect(saved.requestId).toBeUndefined();expect(query.mock.calls.some(x=>x[0].includes('DELETE FROM ops_samples'))).toBe(true);
 });
});
