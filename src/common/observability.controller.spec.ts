import { DataSource } from 'typeorm';
import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { canReadObservability, mapAggregate, ObservabilityController } from './observability.controller';
import { observeHttp, recentServerErrors, routeMetrics } from './operational-metrics';

const token='a'.repeat(64), env={OBSERVABILITY_ENABLED:'true',OBSERVABILITY_READ_TOKEN:token};
describe('read-only observability',()=>{
  const original={...process.env};
  afterEach(()=>{process.env={...original};});
  it('requires enabled flag and exact dedicated token, refuses user JWT or short values',()=>{
    expect(canReadObservability('Bearer '+token,env)).toBe(true);
    expect(canReadObservability('Bearer '+token,{...env,OBSERVABILITY_ENABLED:'false'})).toBe(false);
    for(const auth of [undefined,'Bearer wrong','Bearer '+'b'.repeat(64),'Bearer eyJ.token'])expect(canReadObservability(auth,env)).toBe(false);
  });
  it('disables access without querying the database',async()=>{
    const db={isInitialized:true,query:jest.fn()} as unknown as DataSource;
    const c=new ObservabilityController(db);process.env.OBSERVABILITY_ENABLED='false';
    await expect(c.snapshot()).rejects.toBeInstanceOf(NotFoundException);
    Object.assign(process.env,env);await expect(c.snapshot('Bearer wrong')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(db.query).not.toHaveBeenCalled();
  });
  it('returns only aggregate data and caches the counts',async()=>{
    Object.assign(process.env,env);
    const row={users:'10',newUsers7d:2,books:20,finishedBooks:3,clubs:2,memberships:6,readingSessions7d:10,readers7d:4,openReports:0,backlog:0,email:'never-return'};
    const db={isInitialized:true,query:jest.fn().mockImplementation((sql:string)=>Promise.resolve(sql==='SELECT 1'?[{1:1}]:[row]))} as unknown as DataSource;
    const c=new ObservabilityController(db);const first=await c.snapshot('Bearer '+token);await c.snapshot('Bearer '+token);
    expect(first.ready).toBe(true);expect(first.counts).toEqual(mapAggregate(row));expect(JSON.stringify(first)).not.toContain('never-return');expect(db.query).toHaveBeenCalledTimes(3);
  });
  it('keeps unknown metrics null when the database fails',async()=>{
    Object.assign(process.env,env);const db={isInitialized:true,query:jest.fn().mockRejectedValue(new Error('private'))} as unknown as DataSource;
    const result=await new ObservabilityController(db).snapshot('Bearer '+token);expect(result.ready).toBe(false);expect(result.counts).toBeNull();expect(result.alerts).toContain('DB_UNAVAILABLE');expect(JSON.stringify(result)).not.toContain('private');
  });
  it('groups sanitized routes and omits synthetic probe traffic',()=>{
    const now=Date.now();observeHttp(503,100,now,{method:'GET',route:'/api/books/:id',requestId:'test-correlation'});observeHttp(200,1,now,{method:'GET',route:'/api/observability/snapshot',requestId:'probe'});
    expect(routeMetrics(now)).toEqual(expect.arrayContaining([{method:'GET',route:'/api/books/:id',requests:1,errors5xx:1,p95Ms:100}]));expect(routeMetrics(now).some(r=>r.route.includes('observability'))).toBe(false);expect(recentServerErrors(now)[0].requestId).toBe('test-correlation');
  });
});
