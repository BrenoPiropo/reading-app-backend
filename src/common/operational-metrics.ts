import {Logger} from '@nestjs/common';
import {DataSource} from 'typeorm';
type Sample={at:number;duration:number;status:number};
const samples:Sample[]=[];
const windowMs=300000;
export function observeHttp(status:number,duration:number,now=Date.now()){
 samples.push({at:now,duration,status});while(samples.length>10000||samples[0]?.at<now-windowMs)samples.shift();
}
export function httpMetrics(now=Date.now()){
 const rows=samples.filter(s=>s.at>=now-windowMs),durations=rows.map(s=>s.duration).sort((a,b)=>a-b);
 return {windowSeconds:300,requests:rows.length,errors5xx:rows.filter(s=>s.status>=500).length,p95Ms:durations[Math.max(0,Math.ceil(durations.length*.95)-1)]??0};
}
export function alertsFor(metrics:ReturnType<typeof httpMetrics>,ready:boolean,backlog:number){
 return [...(!ready?['DB_UNAVAILABLE']:[]),...(metrics.requests>=10&&metrics.errors5xx/metrics.requests>=.05?['HTTP_5XX_RATE']:[]),...(metrics.requests>=10&&metrics.p95Ms>=1000?['HTTP_LATENCY']:[]),...(backlog>=100?['PUSH_BACKLOG']:[])];
}
const log=new Logger('OperationalMetrics');
let previous='',lastSent=0;
export async function monitorTick(db:DataSource){
 let ready=true,backlog=0;
 try{const [row]=await db.query("SELECT COUNT(*) total FROM notification_jobs WHERE status='pending' AND scheduled_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 5 MINUTE)");backlog=Number(row.total);}
 catch{ready=false;}
 const metrics=httpMetrics(),alerts=alertsFor(metrics,ready,backlog),message={event:'operational_metrics',metrics,ready,backlog,alerts};
 log.log(JSON.stringify(message));
 const url=process.env.OPERATIONS_WEBHOOK_URL,token=process.env.OPERATIONS_WEBHOOK_SECRET;
 if(!alerts.length){previous='';return;}
 const signature=alerts.join(',');
 if(!url||!token||!url.startsWith('https://')||(previous===signature&&Date.now()-lastSent<900000))return;
 try{const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(message),signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();previous=signature;lastSent=Date.now();}
 catch{log.warn('Operational alert delivery failed');}
}

