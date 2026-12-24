import {sendOperationalEmail} from './operational-email';
import {BadRequestException, Controller, Get, Post, Body, Headers, Query, NotFoundException, UnauthorizedException, Logger} from '@nestjs/common';
import {Throttle} from '@nestjs/throttler';
import {DataSource} from 'typeorm';
import {Public} from '../auth/decorators/public.decorator';
import {canReadObservability,ObservabilityController} from './observability.controller';
import {withDeadline} from './operational-metrics';

const screens=['home','explore','shelf','clubs','profile','book','club','goals','other'];
const kinds=['screen_ready','render_failure','js_fatal'];
type MobileEvent={id:string;kind:string;screen:string;durationMs:number|null};
export function parseMobileEvent(body:unknown):MobileEvent{
 const b=body as Record<string,unknown>;
 if(!b||typeof b!=='object'||Object.keys(b).some(k=>!['id','kind','screen','durationMs'].includes(k))||typeof b.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(b.id)||!kinds.includes(String(b.kind))||!screens.includes(String(b.screen)))throw new BadRequestException('Invalid diagnostic');
 const duration=b.durationMs;
 if(b.kind==='screen_ready'?(typeof duration!=='number'||!Number.isInteger(duration)||duration<0||duration>60000):duration!==null)throw new BadRequestException('Invalid duration');
 return {id:b.id,kind:String(b.kind),screen:String(b.screen),durationMs:duration as number|null};
}
export function reportWindow(raw:unknown){const n=Number(raw??24);if(![1,24,168].includes(n))throw new BadRequestException('Invalid interval');return n;}
const log=new Logger('Observability');
export async function collectPersisted(db:DataSource,controller:ObservabilityController){
 if(process.env.OBSERVABILITY_ENABLED!=='true'||process.env.OBSERVABILITY_PERSIST_ENABLED!=='true')return;
 try{
  const s=await controller.snapshot('Bearer '+process.env.OBSERVABILITY_READ_TOKEN);
  // Do not retain request IDs, logs, or any identifiable data in history.
  const row={at:s.at,ok:s.ready,latencyMs:null,requests:s.metrics.requests,errors5xx:s.metrics.errors5xx,p95Ms:s.metrics.p95Ms,rssMb:s.resources.rssMb,users:s.counts?.users??null,readingSessions7d:s.counts?.readingSessions7d??null};
  await withDeadline(db.query("INSERT INTO ops_samples (minute,snapshot) VALUES (DATE_FORMAT(UTC_TIMESTAMP(),'%Y-%m-%d %H:%i:00'),?) ON DUPLICATE KEY UPDATE snapshot=VALUES(snapshot)",[JSON.stringify(row)]),5000);
  await withDeadline(db.query('DELETE FROM ops_samples WHERE minute<UTC_TIMESTAMP()-INTERVAL 7 DAY'),3000);
  await withDeadline(db.query('DELETE FROM ops_mobile_events WHERE created_at<UTC_TIMESTAMP()-INTERVAL 7 DAY'),3000);
  for(const e of s.errors)if(e.requestId&&/^[0-9a-f-]{36}$/i.test(e.requestId))await withDeadline(db.query('INSERT INTO ops_errors(request_id,created_at,event) VALUES (?,?,?) ON DUPLICATE KEY UPDATE request_id=request_id',[e.requestId,new Date(e.at),JSON.stringify(e)]),2000);
  await withDeadline(db.query('DELETE FROM ops_errors WHERE created_at<UTC_TIMESTAMP()-INTERVAL 7 DAY'),3000);
  await sendOperationalEmail(s.alerts);
 }catch{log.warn('Persistent collection unavailable');}
}
@Controller('observability')
export class ObservabilityExtensionsController{
 constructor(private db:DataSource){}
 private authorize(auth?:string){if(process.env.OBSERVABILITY_ENABLED!=='true')throw new NotFoundException();if(!canReadObservability(auth))throw new UnauthorizedException();}
 @Post('mobile') @Throttle({default:{limit:40,ttl:60000}})
 async mobile(@Body() body:unknown){
  if(process.env.OBSERVABILITY_ENABLED!=='true'||process.env.OBSERVABILITY_MOBILE_ENABLED!=='true'||process.env.OBSERVABILITY_PERSIST_ENABLED!=='true')throw new NotFoundException();
  const b=parseMobileEvent(body);
  await this.db.query('INSERT INTO ops_mobile_events(event_id,kind,screen,duration_ms) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE event_id=event_id',[b.id,b.kind,b.screen,b.durationMs]);
  return {accepted:true};
 }
 @Public() @Get('history') @Throttle({default:{limit:10,ttl:60000}})
 async history(@Headers('authorization') auth?:string,@Query('hours') hours?:string){
  this.authorize(auth);const n=reportWindow(hours);
  if(process.env.OBSERVABILITY_PERSIST_ENABLED!=='true')throw new NotFoundException();
  const rows=await withDeadline(this.db.query('SELECT snapshot FROM ops_samples WHERE minute>=UTC_TIMESTAMP()-INTERVAL ? HOUR ORDER BY minute LIMIT 10080',[n]),5000);
  const errors=await withDeadline(this.db.query('SELECT event FROM ops_errors WHERE created_at>=UTC_TIMESTAMP()-INTERVAL ? HOUR ORDER BY created_at DESC LIMIT 100',[n]),3000);
  return {errors:errors.map((r:{event:unknown})=>typeof r.event==='string'?JSON.parse(r.event):r.event),points:rows.map((r:{snapshot:unknown})=>typeof r.snapshot==='string'?JSON.parse(r.snapshot):r.snapshot)};
 }
 @Public() @Get('product') @Throttle({default:{limit:10,ttl:60000}})
 async product(@Headers('authorization') auth?:string){
  this.authorize(auth);
  if(process.env.OBSERVABILITY_PERSIST_ENABLED!=='true')throw new NotFoundException();
  const mobile=await withDeadline(this.db.query("SELECT kind,screen,COUNT(*) AS count,ROUND(AVG(duration_ms)) AS avgMs FROM ops_mobile_events WHERE created_at>=UTC_TIMESTAMP()-INTERVAL 7 DAY GROUP BY kind,screen"),5000);
  // Mature cohort: users registered 14 to 7 days ago and logged a reading session on days 1–7.
  const [cohort]=await withDeadline(this.db.query(`SELECT COUNT(*) AS eligible, SUM(EXISTS(SELECT 1 FROM books b JOIN reading_sessions s ON s.book_id=b.id WHERE b.users_Id=u.id AND s.created_at>=u.created_at+INTERVAL 1 DAY AND s.created_at<u.created_at+INTERVAL 8 DAY)) AS returned FROM users u WHERE u.created_at>=UTC_TIMESTAMP()-INTERVAL 15 DAY AND u.created_at<UTC_TIMESTAMP()-INTERVAL 8 DAY`),5000);
  return {mobile:mobile.map((r:any)=>({kind:r.kind,screen:r.screen,count:Number(r.count),avgMs:r.avgMs==null?null:Number(r.avgMs)})),retention:{eligible:Number(cohort.eligible),returned:Number(cohort.returned??0)}};
 }
}
