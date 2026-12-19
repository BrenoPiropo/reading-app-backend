import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { readingMetrics } from '../books/reading-metrics';
const RANKS=[{tier:'bronze',label:'Bronze',minXp:0,maxXp:499},{tier:'prata',label:'Prata',minXp:500,maxXp:999},{tier:'ouro',label:'Ouro',minXp:1000,maxXp:1999},{tier:'platina',label:'Platina',minXp:2000,maxXp:3499},{tier:'diamante',label:'Diamante',minXp:3500,maxXp:5999},{tier:'mestre',label:'Mestre',minXp:6000,maxXp:null}];
interface MissionRow{code:string;title:string;description:string;icon:string;metric:string;target:number;reward:number;displayOrder:number}
@Injectable()
export class GamificationService {
 constructor(private readonly db:DataSource){}
 private async addEvent(userId:number,sourceKey:string,type:string,amount:number,metadata:Record<string,unknown>={}){await this.db.query('INSERT IGNORE INTO xp_events (id,user_id,source_key,type,amount,metadata,created_at) VALUES (UUID(),?,?,?,?,?,NOW())',[userId,sourceKey,type,amount,JSON.stringify(metadata)]);}
 private async definitions():Promise<MissionRow[]>{return this.db.query('SELECT code,title,description,icon,metric,target,reward_xp reward,display_order displayOrder FROM mission_definitions WHERE is_active=1 ORDER BY display_order,id');}
 async synchronize(userId:number){
  await this.db.query('INSERT IGNORE INTO gamification_profiles (user_id,total_xp,created_at,updated_at) VALUES (?,0,NOW(),NOW())',[userId]);
  const sessions=await this.db.query('SELECT s.id,s.book_id bookId,b.total_pages totalPages,s.start_page startPage,s.end_page endPage FROM reading_sessions s INNER JOIN books b ON b.id=s.book_id WHERE b.users_Id=?',[userId]);
  for(const item of sessions){const pages=readingMetrics(Number(item.totalPages),0,[{startPage:Number(item.startPage),endPage:Number(item.endPage)}]).pagesRead;if(pages>0)await this.addEvent(userId,`session:${item.id}`,'READING_SESSION',Math.min(1000,pages*2),{sessionId:item.id,pages});}
  const books=await this.db.query('SELECT id,status,total_pages totalPages,current_page currentPage FROM books WHERE users_Id=?',[userId]);
  const finished=books.filter((b:any)=>b.status==='finished'||(Number(b.totalPages)>0&&Number(b.currentPage)>=Number(b.totalPages)));
  for(const item of finished)await this.addEvent(userId,`book-finished:${item.id}`,'BOOK_FINISHED',250,{bookId:item.id});
  const reviews=await this.db.query('SELECT r.id FROM reviews r INNER JOIN books b ON b.id=r.book_id WHERE b.users_Id=?',[userId]);
  for(const item of reviews)await this.addEvent(userId,`review:${item.id}`,'REVIEW_CREATED',150,{reviewId:item.id});
  const insights=await this.db.query('SELECT i.id FROM insights i INNER JOIN books b ON b.id=i.book_id WHERE b.users_Id=?',[userId]);
  for(const item of insights)await this.addEvent(userId,`insight:${item.id}`,'INSIGHT_CREATED',50,{insightId:item.id});
  const byBook = new Map<number, {startPage:number;endPage:number}[]>();
  for(const item of sessions){const id=Number(item.bookId);const ranges=byBook.get(id)||[];ranges.push({startPage:Number(item.startPage),endPage:Number(item.endPage)});byBook.set(id,ranges);}
  const totals=books.reduce((sum:any,b:any)=>{const m=readingMetrics(Number(b.totalPages),Number(b.currentPage),byBook.get(Number(b.id)));return {pages:sum.pages+m.pagesRead,unique:sum.unique+m.uniquePagesRead,position:sum.position+m.position};},{pages:0,unique:0,position:0});
  const pages=totals.pages;
  const metrics:Record<string,number>={sessions:sessions.length,reviews:reviews.length,finished:finished.length,insights:insights.length,pages,books:books.length};
  for(const mission of await this.definitions()){const progress=Math.min(Number(mission.target),metrics[mission.metric]||0);const complete=progress>=Number(mission.target);await this.db.query('INSERT INTO mission_progress (user_id,mission_code,progress,target,completed_at,updated_at) VALUES (?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE progress=VALUES(progress),target=VALUES(target),completed_at=COALESCE(completed_at,VALUES(completed_at)),updated_at=NOW()',[userId,mission.code,progress,mission.target,complete?new Date():null]);if(complete)await this.addEvent(userId,`mission:${userId}:${mission.code}`,'MISSION_COMPLETED',Number(mission.reward),{missionCode:mission.code});}
  await this.db.query('UPDATE gamification_profiles SET total_xp=(SELECT COALESCE(SUM(amount),0) FROM xp_events WHERE user_id=?),updated_at=NOW() WHERE user_id=?',[userId,userId]);
  return { totalBooks:books.length, booksFinished:finished.length, totalPagesRead:totals.pages, uniquePagesRead:totals.unique, totalPosition:totals.position };
 }
 async profile(userId:number){const stats=await this.synchronize(userId);const [profile]=await this.db.query('SELECT total_xp totalXp FROM gamification_profiles WHERE user_id=?',[userId]);const progress=await this.db.query('SELECT mission_code missionCode,progress,target,completed_at completedAt FROM mission_progress WHERE user_id=?',[userId]);const totalXp=Number(profile?.totalXp||0);const rank=[...RANKS].reverse().find(item=>totalXp>=item.minXp)||RANKS[0];const next=RANKS.find(item=>item.minXp>totalXp)||null;const definitions=await this.definitions();return {totalXp,rank,nextRank:next,rankProgress:next?Math.round(((totalXp-rank.minXp)/(next.minXp-rank.minXp))*100):100,stats,missions:definitions.map(item=>{const saved=progress.find((p:any)=>p.missionCode===item.code);return {...item,progress:Number(saved?.progress||0),completed:!!saved?.completedAt};})};}
 async publicProfile(userId: number) {
  const [user] = await this.db.query('SELECT u.id,u.name,COALESCE(g.total_xp,0) totalXp FROM users u LEFT JOIN gamification_profiles g ON g.user_id=u.id WHERE u.id=? AND u.public_profile=1',[userId]);
  if (!user) throw new NotFoundException('Leitor não encontrado.');
  const totalXp = Number(user.totalXp || 0);
  const rank = [...RANKS].reverse().find(item => totalXp >= item.minXp) || RANKS[0];
  return { user: { id: user.id, name: user.name }, gamification: { totalXp, rank } };
 }
 async leaderboard(limit=20) {
  const rows = await this.db.query('SELECT u.id,u.name,g.total_xp totalXp FROM gamification_profiles g INNER JOIN users u ON u.id=g.user_id WHERE u.public_profile=1 ORDER BY g.total_xp DESC,u.id ASC LIMIT ?',[Math.min(100,Math.max(1,Math.trunc(limit)))]);
  return rows.map(row => ({ id: row.id, name: row.name, totalXp: Number(row.totalXp) }));
 }
}
