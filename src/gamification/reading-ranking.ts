import { DataSource } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import {rankingPeriod} from './ranking-policy';

export const rankingPageLimit=(value:unknown)=>{
  const n=Number(value);return Number.isFinite(n)&&n>0?Math.max(1,Math.min(100,Math.trunc(n))):100;
};
export async function readGlobalRanking(db:DataSource,userId:number,limit:unknown,rawPeriod?:unknown){
  const period=rankingPeriod(rawPeriod);
  const dates='d.day<=UTC_DATE()'+(period==='weekly'?' AND d.day>=DATE_SUB(UTC_DATE(),INTERVAL WEEKDAY(UTC_DATE()) DAY)':period==='monthly'?" AND d.day>=DATE_FORMAT(UTC_DATE(),'%Y-%m-01')":'');
  return db.transaction('REPEATABLE READ',async manager=>{
    const [me]=await manager.query(`SELECT (u.reading_ranking_enabled=1 AND u.social_suspended=0) participating, COALESCE((SELECT SUM(d.pages) FROM ranking_daily d WHERE d.user_id=u.id AND ${dates}),0) pages FROM users u WHERE u.id=?`,[userId]);
    if(!me)throw new NotFoundException('Leitor nao encontrado.');
    const rows=await manager.query(`WITH scores AS (
      SELECT u.id,u.name,u.avatar_url avatarUrl,SUM(d.pages) pages FROM users u JOIN ranking_daily d ON d.user_id=u.id AND ${dates} WHERE u.reading_ranking_enabled=1 AND u.social_suspended=0 GROUP BY u.id,u.name,u.avatar_url
    ), ranked AS (
      SELECT id,name,avatarUrl,pages,RANK() OVER (ORDER BY pages DESC) position,ROW_NUMBER() OVER (ORDER BY pages DESC,id ASC) listOrder FROM scores WHERE pages>0
    ) SELECT id,name,avatarUrl,pages,position,listOrder FROM ranked WHERE (listOrder<=? OR id=?) AND NOT EXISTS(SELECT 1 FROM reader_blocks b WHERE (b.blocker_id=? AND b.blocked_id=ranked.id) OR (b.blocked_id=? AND b.blocker_id=ranked.id)) ORDER BY listOrder`,[rankingPageLimit(limit),userId,userId,userId]);
    const top=rankingPageLimit(limit),own=rows.find((r:{id:number})=>Number(r.id)===userId);
    const project=(r:{id:number;name:string;pages:number;position:number;avatarUrl?:string|null})=>({id:Number(r.id),name:r.name,pages:Number(r.pages),position:Number(r.position),...(r.avatarUrl?{avatarUrl:r.avatarUrl}:{})});
    return {metric:'unique_pages',period,rows:rows.filter((r:{listOrder:number})=>Number(r.listOrder)<=top).map(project),me:{participating:Number(me.participating)===1,pages:Number(me.pages),position:own?Number(own.position):null}};
  });
}
