import { ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { calculateXp } from './xp-policy';
import { readGlobalRanking } from './reading-ranking';
import {rankingDaily} from './ranking-policy';
const RANKS=[{tier:'bronze',label:'Bronze',minXp:0,maxXp:499},{tier:'prata',label:'Prata',minXp:500,maxXp:999},{tier:'ouro',label:'Ouro',minXp:1000,maxXp:1999},{tier:'platina',label:'Platina',minXp:2000,maxXp:3499},{tier:'diamante',label:'Diamante',minXp:3500,maxXp:5999},{tier:'mestre',label:'Mestre',minXp:6000,maxXp:null}];
interface MissionRow {code:string;title:string;description:string;icon:string;metric:string;target:number;reward:number;displayOrder:number}
const EMPTY={totalBooks:0,booksFinished:0,totalPagesRead:0,uniquePagesRead:0,totalPosition:0};
@Injectable()
export class GamificationService implements OnModuleInit,OnModuleDestroy {
  private timer?:NodeJS.Timeout;
  private running=false;
  private readonly logger=new Logger(GamificationService.name);
  constructor(private readonly db:DataSource){}
  onModuleInit(){this.timer=setInterval(()=>void this.reconcileBatch(),60000);this.timer.unref();void this.reconcileBatch();}
  onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
  private definitions(db:DataSource|EntityManager=this.db):Promise<MissionRow[]>{return db.query('SELECT code,title,description,icon,metric,target,reward_xp reward,display_order displayOrder FROM mission_definitions WHERE is_active=1 ORDER BY display_order,id');}
  async synchronize(userId:number){
    return this.db.transaction('REPEATABLE READ',async m=>{
      const [user]=await m.query('SELECT id FROM users WHERE id=? FOR UPDATE',[userId]);
      if(!user)return;
      const books=await m.query('SELECT id,total_pages totalPages,current_page currentPage FROM books WHERE users_Id=?',[userId]);
      const sessions=await m.query("SELECT s.book_id bookId,s.start_page startPage,s.end_page endPage,DATE_FORMAT(s.readAt,'%Y-%m-%d') day FROM reading_sessions s JOIN books b ON b.id=s.book_id WHERE b.users_Id=?",[userId]);
      const reviews=await m.query('SELECT r.book_id bookId FROM reviews r JOIN books b ON b.id=r.book_id WHERE b.users_Id=?',[userId]);
      const insights=await m.query('SELECT i.book_id bookId,i.content FROM insights i JOIN books b ON b.id=i.book_id WHERE b.users_Id=?',[userId]);
      const {events,stats,metrics}=calculateXp(books,sessions,reviews,insights);
      const daily=rankingDaily(books,sessions);
      await m.query('DELETE FROM ranking_daily WHERE user_id=?',[userId]);
      for(let i=0;i<daily.length;i+=250){const batch=daily.slice(i,i+250);await m.query('INSERT INTO ranking_daily(user_id,day,pages) VALUES '+batch.map(()=>'(?,?,?)').join(','),batch.flatMap(d=>[userId,d.day,d.pages]));}
      const definitions=await this.definitions(m);
      const missions=definitions.map(d=>{const progress=Math.min(Number(d.target),metrics[d.metric]||0);const completed=progress>=Number(d.target);if(completed)events.push({key:'mission:'+userId+':'+d.code,type:'MISSION_COMPLETED',amount:Number(d.reward),metadata:{missionCode:d.code}});return [userId,d.code,progress,d.target,completed?new Date():null];});
      // Bulk upserts retain stable event IDs; delete derived rewards no longer earned.
      const keys=events.map(e=>e.key);
      await m.query('DELETE FROM xp_events WHERE user_id=?'+(keys.length?' AND source_key NOT IN (?)':''),keys.length?[userId,keys]:[userId]);
      for(let i=0;i<events.length;i+=250){const batch=events.slice(i,i+250);await m.query('INSERT INTO xp_events (id,user_id,source_key,type,amount,metadata) VALUES '+batch.map(()=>'(UUID(),?,?,?,?,?)').join(',')+' ON DUPLICATE KEY UPDATE amount=VALUES(amount),metadata=VALUES(metadata)',batch.flatMap(e=>[userId,e.key,e.type,e.amount,JSON.stringify(e.metadata)]));}
      const codes=definitions.map(d=>d.code);
      await m.query('DELETE FROM mission_progress WHERE user_id=?'+(codes.length?' AND mission_code NOT IN (?)':''),codes.length?[userId,codes]:[userId]);
      if(missions.length)await m.query('INSERT INTO mission_progress (user_id,mission_code,progress,target,completed_at) VALUES '+missions.map(()=>'(?,?,?,?,?)').join(',')+' ON DUPLICATE KEY UPDATE progress=VALUES(progress),target=VALUES(target),completed_at=IF(VALUES(completed_at) IS NULL,NULL,COALESCE(completed_at,VALUES(completed_at)))',missions.flat());
      const xp=Math.min(4294967295,events.reduce((sum,e)=>sum+e.amount,0));
      await m.query('INSERT INTO gamification_profiles (user_id,total_xp,stats,reconciled_at) VALUES (?,?,?,UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE total_xp=VALUES(total_xp),stats=VALUES(stats),reconciled_at=VALUES(reconciled_at)',[userId,xp,JSON.stringify(stats)]);
    });
  }
  async reconcileBatch(){if(this.running)return;this.running=true;try{
    const rows=await this.db.query('SELECT u.id FROM users u LEFT JOIN gamification_profiles g ON g.user_id=u.id WHERE g.reconciled_at IS NULL OR g.reconciled_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 15 MINUTE) ORDER BY g.reconciled_at,u.id LIMIT 25');
    for(const row of rows){try{await this.synchronize(Number(row.id));}catch{this.logger.warn('XP reconcile failed; will retry');}}
  }catch{this.logger.warn('XP batch failed');}finally{this.running=false;}}
  async profile(userId:number){return this.db.transaction('REPEATABLE READ',async m=>{
    const [profile]=await m.query('SELECT total_xp totalXp,stats FROM gamification_profiles WHERE user_id=? AND reconciled_at IS NOT NULL',[userId]);
    const progress=profile?await m.query('SELECT mission_code missionCode,progress,target,completed_at completedAt FROM mission_progress WHERE user_id=?',[userId]):[];
    const totalXp=Number(profile?.totalXp||0),stats=typeof profile?.stats==='string'?JSON.parse(profile.stats):profile?.stats||EMPTY;
    const rank=[...RANKS].reverse().find(item=>totalXp>=item.minXp)||RANKS[0],next=RANKS.find(item=>item.minXp>totalXp)||null;
    return {totalXp,rank,nextRank:next,rankProgress:next?Math.round(((totalXp-rank.minXp)/(next.minXp-rank.minXp))*100):100,stats,missions:(await this.definitions(m)).map(item=>{const saved=progress.find((p:any)=>p.missionCode===item.code);return {...item,progress:Number(saved?.progress||0),completed:!!saved?.completedAt};})};
  });}
  async publicProfile(userId:number){
    const [user]=await this.db.query('SELECT u.id,u.name,COALESCE(g.total_xp,0) totalXp FROM users u LEFT JOIN gamification_profiles g ON g.user_id=u.id AND g.reconciled_at IS NOT NULL WHERE u.id=? AND u.public_profile=1',[userId]);
    if(!user)throw new NotFoundException('Leitor nao encontrado.');
    const totalXp=Number(user.totalXp||0),rank=[...RANKS].reverse().find(item=>totalXp>=item.minXp)||RANKS[0];return {user:{id:user.id,name:user.name},gamification:{totalXp,rank}};
  }
  async leaderboard(limit=20){const rows=await this.db.query('SELECT u.id,u.name,COALESCE(g.total_xp,0) totalXp FROM users u LEFT JOIN gamification_profiles g ON g.user_id=u.id AND g.reconciled_at IS NOT NULL WHERE u.public_profile=1 ORDER BY totalXp DESC,u.id ASC LIMIT ?',[Math.min(100,Math.max(1,Math.trunc(limit)))]);return rows.map((row:{id:number;name:string;totalXp:number})=>({id:row.id,name:row.name,totalXp:Number(row.totalXp)}));}
  async readingRanking(userId:number,limit?:string,period?:string){return readGlobalRanking(this.db,userId,limit,period);}
  async setRankingParticipation(userId:number,participating:boolean){
    if(participating)await this.synchronize(userId);
    const result=await this.db.query('UPDATE users SET reading_ranking_enabled=? WHERE id=?'+(participating?' AND social_suspended=0':''),[participating?1:0,userId]);
    if(participating&&result.affectedRows===0)throw new ForbiddenException('Ranking indisponivel para esta conta.');
    return {participating};
  }
}
