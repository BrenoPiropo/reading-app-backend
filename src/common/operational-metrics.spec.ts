import {alertsFor,httpMetrics,observeHttp,resourceSample,validAlertDestination,withDeadline,monitorTick} from './operational-metrics';
import {DataSource} from 'typeorm';
import {Logger} from '@nestjs/common';
describe('FS43 operational alert thresholds',()=>{
 it('counts only the five minute window and calculates p95',()=>{
  const now=Date.now();observeHttp(500,2000,now-400000);
  for(let i=0;i<10;i++)observeHttp(i===9?500:200,i===9?1200:100,now);
  expect(httpMetrics(now)).toEqual({windowSeconds:300,requests:10,errors5xx:1,p95Ms:1200});
  expect(alertsFor(httpMetrics(now),true,0)).toEqual(['HTTP_5XX_RATE','HTTP_LATENCY']);
  expect(httpMetrics(now+300001).requests).toBe(0);
 });
 it('flags readiness and delayed push backlog independent of request volume',()=>{
  expect(alertsFor({windowSeconds:300,requests:0,errors5xx:0,p95Ms:0},false,100)).toEqual(['DB_UNAVAILABLE','PUSH_BACKLOG']);
 });
 it('flags resource pressure without identifiers or request data',()=>{
  expect(alertsFor({windowSeconds:300,requests:0,errors5xx:0,p95Ms:0},true,0,{rssMb:600,heapUsedMb:100,eventLoopUtilization:.95,uptimeSeconds:120},512)).toEqual(['PROCESS_MEMORY','EVENT_LOOP_BUSY']);
  expect(resourceSample()).toEqual({rssMb:expect.any(Number),heapUsedMb:expect.any(Number),eventLoopUtilization:expect.any(Number),uptimeSeconds:expect.any(Number)});
 });
 it('requires a TLS destination and a strong secret',()=>{
  expect(validAlertDestination('https://alerts.example.test/webhook','x'.repeat(32))).toBe(true);
  for(const destination of ['http://alerts.example.test','https://u:p@alerts.example.test','https://alerts.example.test/#abc','invalid'])expect(validAlertDestination(destination,'x'.repeat(32))).toBe(false);
  expect(validAlertDestination('https://alerts.example.test','short')).toBe(false);
 });
 it('fails a stalled probe within its deadline',async()=>{
  await expect(withDeadline(new Promise(()=>{}),10)).rejects.toThrow('Probe timeout');
  await expect(withDeadline(Promise.resolve(7),100)).resolves.toBe(7);
 });
 it('retries failed alert delivery, deduplicates success and sends only metrics',async()=>{
  const url=process.env.OPERATIONS_WEBHOOK_URL,secret=process.env.OPERATIONS_WEBHOOK_SECRET,rss=process.env.OPERATIONS_RSS_LIMIT_MB;
  process.env.OPERATIONS_WEBHOOK_URL='https://alerts.example.test/hook';process.env.OPERATIONS_WEBHOOK_SECRET='x'.repeat(32);process.env.OPERATIONS_RSS_LIMIT_MB='65536';
  const transport=jest.spyOn(global,'fetch').mockResolvedValueOnce(new Response('{}',{status:503})).mockResolvedValueOnce(new Response('{}',{status:200}));
  const log=jest.spyOn(Logger.prototype,'log').mockImplementation(()=>{}),warn=jest.spyOn(Logger.prototype,'warn').mockImplementation(()=>{});
  const db={query:jest.fn().mockResolvedValue([{total:105}])} as unknown as DataSource;
  try{
   await monitorTick(db);await monitorTick(db);await monitorTick(db);
   expect(transport).toHaveBeenCalledTimes(2);expect(transport.mock.calls[0][1]?.redirect).toBe('error');
   const body=JSON.parse(String(transport.mock.calls[0][1]?.body));expect(body.alerts).toContain('PUSH_BACKLOG');expect(Object.keys(body).sort()).toEqual(['alerts','backlog','event','metrics','ready','resources']);
  }finally{transport.mockRestore();log.mockRestore();warn.mockRestore();if(url===undefined)delete process.env.OPERATIONS_WEBHOOK_URL;else process.env.OPERATIONS_WEBHOOK_URL=url;if(secret===undefined)delete process.env.OPERATIONS_WEBHOOK_SECRET;else process.env.OPERATIONS_WEBHOOK_SECRET=secret;if(rss===undefined)delete process.env.OPERATIONS_RSS_LIMIT_MB;else process.env.OPERATIONS_RSS_LIMIT_MB=rss;}
 });
});
