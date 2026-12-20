import {alertsFor,httpMetrics,observeHttp} from './operational-metrics';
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
});
