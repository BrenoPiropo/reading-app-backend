import { BadRequestException } from '@nestjs/common';
import { isCivilDate } from '../books/reading-metrics';
export const DEFAULT_ZONE='America/Sao_Paulo';
export function validZone(zone:unknown):zone is string {if(typeof zone!=='string'||zone.length>64)return false;try{new Intl.DateTimeFormat('en',{timeZone:zone});return true;}catch{return false;}}
function parts(at:Date,zone:string){const items=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(at);return Object.fromEntries(items.map(i=>[i.type,i.value]));}
export function localClock(at:Date,zone:string){const p=parts(at,zone);return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};}
export function meetingInstant(date:string,time:string,zone:string):Date {
  if(!isCivilDate(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!validZone(zone))throw new BadRequestException('Data, hora ou fuso invalido.');
  const target=Date.parse(date+'T'+time+':00Z');const match:number[]=[];
  // Offsets from nearby days identify both sides of a DST transition, including fractional offsets.
  for(const sample of [target-86400000,target,target+86400000]){
    const clock=localClock(new Date(sample),zone);const offset=Date.parse(clock.date+'T'+clock.time+':00Z')-sample;
    const instant=target-offset;const candidate=localClock(new Date(instant),zone);
    if(candidate.date===date&&candidate.time===time&&!match.includes(instant))match.push(instant);
  }
  if(match.length!==1)throw new BadRequestException('Horario local inexistente ou ambiguo.');
  return new Date(match[0]);
}
export function inactivityEligible(now:Date,zone:string,created:Date,lastRead:string|null){
  if(!validZone(zone)||now.getTime()-created.getTime()<86400000)return false;
  const local=localClock(now,zone);
  if(local.time<'09:00'||local.time>='20:00')return false;
  const yesterday=new Date(Date.parse(local.date+'T00:00:00Z')-86400000).toISOString().slice(0,10);
  return !lastRead||lastRead<yesterday;
}
export function dailyGoalReminderEligible(now:Date,zone:string,target:number,pages:number){
  if(!validZone(zone)||!Number.isFinite(target)||target<=0||!Number.isFinite(pages)||pages<0)return false;
  const {time}=localClock(now,zone);
  return time>='18:00'&&time<'20:00'&&pages<target;
}

