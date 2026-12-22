import { ConflictException, HttpException, InternalServerErrorException, Injectable, Logger, OnModuleDestroy, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { DataSource,EntityManager } from 'typeorm';
import { createHash,randomUUID } from 'crypto';
import { ExpoPushProvider,ExpoOutcome } from './expo-push.provider';
import { DEFAULT_ZONE,dailyGoalReminderEligible,inactivityEligible,localClock,meetingInstant } from './time-policy';
const MAX_ATTEMPTS=5,MAX_RECEIPTS=96;
const hash=(key:string)=>createHash('sha256').update(key).digest('hex');
const payloadOf=(data:any)=>typeof data==='string'?JSON.parse(data):data||{};
@Injectable()
export class NotificationsService implements OnModuleInit,OnModuleDestroy {
  private readonly logger=new Logger(NotificationsService.name);
  private timer?:NodeJS.Timeout;private running=false;
  constructor(private readonly db:DataSource,private readonly provider:ExpoPushProvider){}
  onModuleInit(){if(process.env.NOTIFICATIONS_WORKER_ENABLED!=='true')return;this.timer=setInterval(()=>void this.tick(),60000);this.timer.unref();void this.tick();}
  onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
  async registerToken(userId:number,token:string,platform:string,installationKey:string,version:number,expires:number,timeZone?:string,sessionId?:string){
    const installation=hash(installationKey.toLowerCase());
    try{return await this.db.transaction(async m=>{
      const [user]=await m.query('SELECT auth_version version FROM users WHERE id=? FOR UPDATE',[userId]);
      if(!user||Number(user.version)!==version||!Number.isSafeInteger(expires)||expires*1000<=Date.now())throw new UnauthorizedException();
      if(sessionId&&!(await m.query("SELECT id FROM auth_sessions WHERE id=? AND user_id=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP()",[sessionId,userId])).length)throw new UnauthorizedException();
      if(timeZone)await m.query('UPDATE users SET time_zone=? WHERE id=?',[timeZone,userId]);
      const [existing]=await m.query('SELECT id,user_id userId,installation_hash installation,token,auth_version version,is_active active FROM push_tokens WHERE installation_hash=? FOR UPDATE',[installation]);
      const [owner]=await m.query('SELECT id,user_id userId,installation_hash installation FROM push_tokens WHERE token=? FOR UPDATE',[token]);
      if(owner&&((owner.installation&&owner.installation!==installation)||(!owner.installation&&Number(owner.userId)!==userId)))throw new ConflictException('Token vinculado a outra instalacao.');
      if(existing&&owner&&owner.id!==existing.id){if(owner.installation)throw new ConflictException('Token vinculado a outra instalacao.');await m.query('DELETE FROM push_tokens WHERE id=?',[owner.id]);}
      const id=existing?.id||owner?.id;
      if(id){
        const changed=!existing||!existing.active||Number(existing.userId)!==userId||existing.token!==token||Number(existing.version)!==version;
        await m.query('UPDATE push_tokens SET user_id=?,token=?,platform=?,installation_hash=?,auth_version=?,expires_at=?,is_active=1,binding_version=binding_version+?,updated_at=UTC_TIMESTAMP() WHERE id=?',[userId,token,platform,installation,version,new Date(Date.now()+30*86400000),changed?1:0,id]);
      }else await m.query('INSERT INTO push_tokens(user_id,token,platform,installation_hash,auth_version,expires_at,is_active,binding_version) VALUES (?,?,?,?,?,?,1,1)',[userId,token,platform,installation,version,new Date(Date.now()+30*86400000)]);
      if(sessionId)await m.query("UPDATE push_tokens SET auth_session_id=? WHERE installation_hash=?",[sessionId,installation]);
      return {registered:true};
    });}catch(error){if(error?.code==='ER_DUP_ENTRY'||error?.driverError?.code==='ER_DUP_ENTRY')throw new ConflictException('Vinculo concorrente; tente novamente.');if(error instanceof HttpException)throw error;throw new InternalServerErrorException('Nao foi possivel registrar o dispositivo.');}
  }
  async revokeInstallation(installationKey:string){await this.db.query('UPDATE push_tokens SET is_active=0,binding_version=binding_version+1 WHERE installation_hash=? AND is_active=1',[hash(installationKey.toLowerCase())]);return {removed:true};}
  async removeToken(userId:number,installationKey:string){await this.db.query('UPDATE push_tokens SET is_active=0,binding_version=binding_version+1 WHERE user_id=? AND installation_hash=? AND is_active=1',[userId,hash(installationKey.toLowerCase())]);return {removed:true};}
  private async enqueue(userId:number,type:string,title:string,body:string,scheduledAt:Date,dedupKey:string,payload:Record<string,unknown>={},db:DataSource|EntityManager=this.db){
    await db.query("INSERT IGNORE INTO notification_jobs(id,user_id,type,title,body,payload,scheduled_at,status,attempts,dedup_key,created_at) VALUES(UUID(),?,?,?,?,?,?,'pending',0,?,UTC_TIMESTAMP())",[userId,type,title,body,JSON.stringify(payload),scheduledAt,dedupKey]);
  }
  async notifyClub(clubId:string,type:'CLUB_BOOK_NEW'|'CLUB_BOOK_FINISHED'|'CLUB_MEETING_NEW',body:string,payload:Record<string,unknown>,dedupSuffix:string,db:DataSource|EntityManager=this.db){
    const users=await db.query('SELECT cm.user_id userId FROM club_members cm JOIN users u ON u.id=cm.user_id WHERE cm.club_id=? AND u.club_notifications_enabled=1',[clubId]);
    for(const user of users)await this.enqueue(Number(user.userId),type,'Clube de Leitura',body,new Date(),type+':'+clubId+':'+dedupSuffix+':'+user.userId,payload,db);
  }
  async scheduleMeetingReminder(clubId:string,meetingId:string,date:string,time:string,zone=DEFAULT_ZONE,db:DataSource|EntityManager=this.db){
    const meeting=meetingInstant(date,time,zone),at=new Date(meeting.getTime()-300000);
    if(at.getTime()<=Date.now())return;
    const users=await this.db.query('SELECT cm.user_id userId FROM club_members cm JOIN users u ON u.id=cm.user_id WHERE cm.club_id=? AND u.club_notifications_enabled=1',[clubId]);
    for(const user of users)await this.enqueue(Number(user.userId),'CLUB_MEETING_REMINDER','Reuniao em 5 minutos','Confira o aplicativo.',at,'meeting-reminder:'+meetingId+':'+user.userId,{clubId,meetingId,meetingAt:meeting.toISOString()},db);
  }
  private async lastRead(userId:number,localDate:string){const [row]=await this.db.query("SELECT DATE_FORMAT(MAX(s.readAt),'%Y-%m-%d') lastRead FROM reading_sessions s JOIN books b ON b.id=s.book_id WHERE b.users_Id=? AND s.readAt<=?",[userId,localDate]);return row?.lastRead||null;}
  private async pagesToday(userId:number,day:string){const [row]=await this.db.query('SELECT COALESCE(SUM(CASE WHEN s.start_page>=0 THEN GREATEST(0,LEAST(b.total_pages,s.end_page)-GREATEST(1,s.start_page)+1) ELSE 0 END),0) pages FROM reading_sessions s JOIN books b ON b.id=s.book_id WHERE b.users_Id=? AND s.readAt=?',[userId,day]);return Number(row?.pages??0);}
  async enqueueInactive(now=new Date()){
    const users=await this.db.query('SELECT u.id,u.time_zone zone,u.created_at created FROM users u WHERE u.reading_reminders_enabled=1 AND EXISTS(SELECT 1 FROM push_tokens t WHERE t.user_id=u.id AND t.is_active=1 AND t.auth_version=u.auth_version AND t.expires_at>UTC_TIMESTAMP() AND (t.auth_session_id IS NULL OR EXISTS(SELECT 1 FROM auth_sessions s WHERE s.id=t.auth_session_id AND s.user_id=t.user_id AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP())))');
    for(const u of users){const local=localClock(now,u.zone);if(inactivityEligible(now,u.zone,new Date(u.created),await this.lastRead(u.id,local.date))){await this.enqueue(u.id,'READING_INACTIVITY','Sua leitura espera','Confira sua estante.',now,'reading-reminder:'+u.id+':'+local.date,{localDate:local.date});continue;}
      if(local.time>='18:00'&&local.time<'20:00'){const [goal]=await this.db.query('SELECT daily_goal_pages target FROM users WHERE id=?',[u.id]);if(dailyGoalReminderEligible(now,u.zone,Number(goal?.target),await this.pagesToday(u.id,local.date)))await this.enqueue(u.id,'READING_GOAL','Sua meta de hoje','Ainda da tempo de registrar uma leitura.',now,'reading-reminder:'+u.id+':'+local.date,{localDate:local.date});}}
  }
  private async eligible(job:any,now=new Date()){
    const [u]=await this.db.query('SELECT club_notifications_enabled club,reading_reminders_enabled reading,time_zone zone,created_at created FROM users WHERE id=?',[job.userId]);
    if(!u)return false;
    const data=payloadOf(job.payload);
    if(job.type==='READING_INACTIVITY'){const clock=localClock(now,u.zone);return !!u.reading&&data.localDate===clock.date&&inactivityEligible(now,u.zone,new Date(u.created),await this.lastRead(job.userId,clock.date));}
    if(job.type==='READING_GOAL'){const clock=localClock(now,u.zone);const [goal]=await this.db.query('SELECT daily_goal_pages target FROM users WHERE id=?',[job.userId]);return !!u.reading&&data.localDate===clock.date&&dailyGoalReminderEligible(now,u.zone,Number(goal?.target),await this.pagesToday(job.userId,clock.date));}
    if(!u.club||!data.clubId)return false;
    const [member]=await this.db.query('SELECT id FROM club_members WHERE user_id=? AND club_id=?',[job.userId,data.clubId]);
    if(!member)return false;
    if(job.type==='CLUB_MEETING_REMINDER'){const [meeting]=await this.db.query('SELECT id FROM club_meetings WHERE id=? AND club_id=?',[data.meetingId,data.clubId]);return !!meeting&&Date.parse(data.meetingAt)>now.getTime();}
    return true;
  }
  async claim(jobId:string,owner:string){
    const result=await this.db.query("UPDATE notification_jobs SET status='processing',lease_owner=?,lease_until=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 2 MINUTE),attempts=attempts+1 WHERE id=? AND ((status='pending' AND scheduled_at<=UTC_TIMESTAMP()) OR (status='processing' AND lease_until<=UTC_TIMESTAMP()))",[owner,jobId]);
    return result.affectedRows===1;
  }
  private async renew(jobId:string,owner:string){const result=await this.db.query("UPDATE notification_jobs SET lease_until=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 2 MINUTE) WHERE id=? AND lease_owner=? AND status='processing' AND lease_until>UTC_TIMESTAMP()",[jobId,owner]);return result.affectedRows===1;}
  private async finish(jobId:string,owner:string,status:string,error:string|null,next:Date|null=null){
    await this.db.query("UPDATE notification_jobs SET status=?,last_error=?,scheduled_at=COALESCE(?,scheduled_at),sent_at=IF(?='sent',UTC_TIMESTAMP(),sent_at),lease_owner=NULL,lease_until=NULL WHERE id=? AND lease_owner=? AND status='processing'",[status,error,next,status,jobId,owner]);
  }
  private async change(job:any,owner:string,d:any,status:string,error:string|null,next:Date|null=null,ticket:string|null=null){
    await this.db.query('UPDATE notification_deliveries d JOIN notification_jobs j ON j.id=d.job_id SET d.status=?,d.last_error=?,d.next_at=COALESCE(?,d.next_at),d.ticket_id=? WHERE d.id=? AND j.lease_owner=? AND j.status=\'processing\'',[status,error,next,ticket,d.id,owner]);
  }
  private async currentToken(job:any,d:any){const [token]=await this.db.query('SELECT t.token FROM push_tokens t JOIN users u ON u.id=t.user_id WHERE t.id=? AND t.user_id=? AND t.binding_version=? AND t.is_active=1 AND t.auth_version=u.auth_version AND t.expires_at>UTC_TIMESTAMP() AND (t.auth_session_id IS NULL OR EXISTS(SELECT 1 FROM auth_sessions s WHERE s.id=t.auth_session_id AND s.user_id=t.user_id AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP()))',[d.token_id,job.userId,d.binding_version]);return token?.token as string|undefined;}
  private async outcome(job:any,owner:string,d:any,result:ExpoOutcome,receipt:boolean){
    if(result.status==='ok'){
      if(receipt){await this.change(job,owner,d,'sent',null,null,d.ticket_id);return;}
      if(result.id){await this.change(job,owner,d,'ticket',null,new Date(Date.now()+15*60000),result.id);return;}
      await this.retry(job,owner,d,'INVALID_TICKET');return;
    }
    const code=String(result.details?.error||'PROVIDER_ERROR').slice(0,80);
    if(code==='DeviceNotRegistered'){await this.db.query('UPDATE push_tokens SET is_active=0 WHERE id=? AND binding_version=?',[d.token_id,d.binding_version]);await this.change(job,owner,d,'failed',code);return;}
    if(code==='MessageRateExceeded')await this.retry(job,owner,d,code);
    else await this.change(job,owner,d,'failed',code);
  }
  private async retry(job:any,owner:string,d:any,code:string){
    const attempts=Number(d.attempts);
    await this.change(job,owner,d,attempts>=MAX_ATTEMPTS?'failed':'pending',code,attempts>=MAX_ATTEMPTS?null:new Date(Date.now()+Math.min(3600,60*2**Math.max(0,attempts-1))*1000));
  }
  private async handle(job:any,owner:string,d:any){
    if(!await this.renew(job.id,owner))return;
    if(d.status==='ticket'){
      await this.db.query('UPDATE notification_deliveries SET receipt_checks=receipt_checks+1 WHERE id=?',[d.id]);
      try{const result=await this.provider.receipt(d.ticket_id);if(result){await this.outcome(job,owner,d,result,true);return;}}catch{/* retry receipt lookup, not send */}
      await this.change(job,owner,d,Number(d.receipt_checks)+1>=MAX_RECEIPTS?'failed':'ticket','RECEIPT_UNAVAILABLE',new Date(Date.now()+15*60000),d.ticket_id);return;
    }
    if(!await this.eligible(job)){await this.change(job,owner,d,'cancelled','PREFERENCE_OR_MEMBERSHIP');return;}
    const token=await this.currentToken(job,d);if(!token){await this.change(job,owner,d,'cancelled','BINDING_INVALID');return;}
    if(Number(d.attempts)>=MAX_ATTEMPTS){await this.change(job,owner,d,'failed','ATTEMPTS_EXHAUSTED');return;}
    await this.db.query('UPDATE notification_deliveries SET attempts=attempts+1 WHERE id=?',[d.id]);d.attempts=Number(d.attempts)+1;
    try{await this.outcome(job,owner,d,await this.provider.send(token),false);}catch{await this.retry(job,owner,d,'SEND_UNAVAILABLE');}
  }
  async dispatch(){
    const due=await this.db.query("SELECT id FROM notification_jobs WHERE (status='pending' AND scheduled_at<=UTC_TIMESTAMP()) OR (status='processing' AND lease_until<=UTC_TIMESTAMP()) ORDER BY scheduled_at LIMIT 20");
    for(const {id} of due){
      const owner=randomUUID();if(!await this.claim(id,owner))continue;
      try{
        const [job]=await this.db.query('SELECT id,user_id userId,type,payload,attempts FROM notification_jobs WHERE id=?',[id]);
        const [count]=await this.db.query('SELECT COUNT(*) total FROM notification_deliveries WHERE job_id=?',[id]);
        if(!Number(count.total)){
          if(!await this.eligible(job)){await this.finish(id,owner,'cancelled','PREFERENCE_OR_MEMBERSHIP');continue;}
          await this.db.query("INSERT IGNORE INTO notification_deliveries(id,job_id,token_id,binding_version,next_at) SELECT UUID(),?,t.id,t.binding_version,UTC_TIMESTAMP() FROM push_tokens t JOIN users u ON u.id=t.user_id WHERE t.user_id=? AND t.is_active=1 AND t.auth_version=u.auth_version AND t.expires_at>UTC_TIMESTAMP() AND (t.auth_session_id IS NULL OR EXISTS(SELECT 1 FROM auth_sessions s WHERE s.id=t.auth_session_id AND s.user_id=t.user_id AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP()))",[id,job.userId]);
        }
        const deliveries=await this.db.query("SELECT * FROM notification_deliveries WHERE job_id=? AND status IN ('pending','ticket') AND next_at<=UTC_TIMESTAMP() LIMIT 100",[id]);
        for(const d of deliveries)await this.handle(job,owner,d);
        const [summary]=await this.db.query("SELECT COUNT(*) total,SUM(status='sent') sent,SUM(status='failed') failed,SUM(status IN ('pending','ticket')) remaining,MIN(IF(status IN ('pending','ticket'),next_at,NULL)) nextAt FROM notification_deliveries WHERE job_id=?",[id]);
        if(Number(summary.remaining))await this.finish(id,owner,'pending',null,new Date(summary.nextAt));
        else await this.finish(id,owner,Number(summary.failed)?'failed':Number(summary.sent)?'sent':'cancelled',Number(summary.failed)?'DELIVERY_FAILED':Number(summary.sent)?null:'NO_ELIGIBLE_TOKEN');
      }catch{this.logger.warn('Notification job deferred after error');const [state]=await this.db.query('SELECT attempts FROM notification_jobs WHERE id=?',[id]);await this.finish(id,owner,Number(state?.attempts)>=100?'failed':'pending','WORKER_ERROR',new Date(Date.now()+60000));}
    }
  }
  private async tick(){if(this.running)return;this.running=true;try{await this.enqueueInactive();await this.dispatch();const [backlog]=await this.db.query("SELECT COUNT(*) total FROM notification_jobs WHERE status='pending' AND scheduled_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 5 MINUTE)");if(Number(backlog.total)>100)this.logger.warn('Notification backlog exceeds threshold');}catch{this.logger.warn('Notification worker failed');}finally{this.running=false;}}
}
