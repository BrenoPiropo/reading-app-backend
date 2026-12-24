import {DEFAULT_ZONE,localClock,validZone} from '../notifications/time-policy';

type Period='daily'|'weekly'|'monthly';
export type GoalTargets={daily:number;weekly:number|null;monthly:number|null};
export type GoalDates={start:string;end:string};
const shift=(date:string,days:number)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);

export function goalPeriods(now:Date,zone?:string){
  const timeZone=validZone(zone)?zone:DEFAULT_ZONE;
  const today=localClock(now,timeZone).date;
  const weekday=new Date(today+'T00:00:00Z').getUTCDay();
  const monday=shift(today,-((weekday+6)%7));
  const start=today.slice(0,7)+'-01';
  const [year,month]=today.split('-').map(Number);
  const end=new Date(Date.UTC(year,month,0)).toISOString().slice(0,10);
  const periods:Record<Period,GoalDates>={daily:{start:today,end:today},weekly:{start:monday,end:shift(monday,6)},monthly:{start,end}};
  return {today,timeZone,periods};
}

export function goalSummary(targets:GoalTargets,now:Date,zone:string|undefined,rows:{readDate:string;pages:string|number}[]){
  const {today,timeZone,periods}=goalPeriods(now,zone);
  const items=(Object.keys(periods) as Period[]).map(period=>{
    const dates=periods[period],target=targets[period];
    const pagesRead=rows.filter(r=>r.readDate>=dates.start&&r.readDate<=dates.end&&r.readDate<=today)
      .reduce((sum,r)=>sum+Math.max(0,Number(r.pages)||0),0);
    return {period,...dates,target,pagesRead,remaining:target===null?null:Math.max(0,target-pagesRead),completed:target!==null&&pagesRead>=target};
  });
  return {today,timeZone,goals:items};
}
