import { catalogMetrics } from '../catalog/catalog.service';
import { Controller, Get, Headers, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { createHash, timingSafeEqual } from 'node:crypto';
import { Public } from '../auth/decorators/public.decorator';
import { alertsFor, httpMetrics, recentServerErrors, resourceSample, routeMetrics, withDeadline } from './operational-metrics';

export function canReadObservability(auth: string | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  const token = env.OBSERVABILITY_READ_TOKEN;
  if (env.OBSERVABILITY_ENABLED !== 'true' || !token || !/^[a-f0-9]{64}$/i.test(token)) return false;
  if (!auth || !/^Bearer [a-f0-9]{64}$/i.test(auth)) return false;
  const hash = (v: string) => createHash('sha256').update(v).digest();
  return timingSafeEqual(hash(auth.slice(7)), hash(token));
}

const aggregateSql = `SELECT
  (SELECT COUNT(*) FROM users) AS users,
  (SELECT COUNT(*) FROM users WHERE created_at >= UTC_TIMESTAMP()-INTERVAL 7 DAY) AS newUsers7d,
  (SELECT COUNT(*) FROM books) AS books,
  (SELECT COUNT(*) FROM books WHERE status='finished') AS finishedBooks,
  (SELECT COUNT(*) FROM clubs) AS clubs,
  (SELECT COUNT(*) FROM club_members) AS memberships,
  (SELECT COUNT(*) FROM reading_sessions WHERE created_at >= UTC_TIMESTAMP()-INTERVAL 7 DAY) AS readingSessions7d,
  (SELECT COUNT(DISTINCT b.users_Id) FROM reading_sessions s JOIN books b ON b.id=s.book_id WHERE s.created_at >= UTC_TIMESTAMP()-INTERVAL 7 DAY) AS readers7d,
  (SELECT COUNT(*) FROM reader_reports WHERE status='open') AS openReports,
  (SELECT COUNT(*) FROM notification_jobs WHERE status='pending' AND scheduled_at < UTC_TIMESTAMP()-INTERVAL 5 MINUTE) AS backlog`;
const countKeys = ['users','newUsers7d','books','finishedBooks','clubs','memberships','readingSessions7d','readers7d','openReports','backlog'] as const;
export type AggregateCounts = Record<typeof countKeys[number], number>;
export function mapAggregate(row: Record<string,unknown>): AggregateCounts {
  return Object.fromEntries(countKeys.map(key=>{const count=Number(row[key]);if(row[key]==null||!Number.isSafeInteger(count)||count<0)throw new Error('Invalid aggregate');return [key,count];})) as AggregateCounts;
}

@Controller('observability')
export class ObservabilityController {
  private cached: {at:number;counts:AggregateCounts}|null=null;
  private pending: Promise<{at:number;counts:AggregateCounts}>|null=null;
  constructor(private readonly db:DataSource){}

  private async getCounts(){
    if(this.cached && Date.now()-this.cached.at<300000)return this.cached;
    if(!this.pending){
      this.pending=this.db.query(aggregateSql).then(([row])=>{const value={at:Date.now(),counts:mapAggregate(row)};this.cached=value;return value;}).finally(()=>{this.pending=null;});
    }
    return withDeadline(this.pending,3000);
  }

  @Public() @Get('snapshot') @Throttle({default:{limit:10,ttl:60000}})
  async snapshot(@Headers('authorization') auth?:string){
    if(process.env.OBSERVABILITY_ENABLED!=='true')throw new NotFoundException();
    if(!canReadObservability(auth))throw new UnauthorizedException();
    let ready=false;
    try{if(this.db.isInitialized){await withDeadline(this.db.query('SELECT 1'),2000);ready=true;}}catch{/* No database details leave the process. */}
    let aggregated: {at:number;counts:AggregateCounts}|null=null;
    if(ready)try{aggregated=await this.getCounts();}catch{/* Missing metrics are not zeros. */}
    const metrics=httpMetrics(), resources=resourceSample();
    const rssLimit=Number(process.env.OPERATIONS_RSS_LIMIT_MB??512);
    return {version:1,environment:process.env.APP_ENV??'development',at:new Date().toISOString(),ready,metrics,resources,rssLimitMb:rssLimit,
      aggregateAt:aggregated?new Date(aggregated.at).toISOString():null,counts:aggregated?.counts??null,
      catalog:catalogMetrics(),routes:routeMetrics(),errors:recentServerErrors(),alerts:alertsFor(metrics,ready,aggregated?.counts.backlog??0,resources,rssLimit)};
  }
}
