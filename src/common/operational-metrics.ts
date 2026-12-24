import {Logger} from '@nestjs/common';
import {DataSource} from 'typeorm';
import {performance} from 'node:perf_hooks';
type Sample={at:number;duration:number;status:number;method?:string;route?:string;requestId?:string};
const samples:Sample[]=[];
const windowMs=300000;
export function observeHttp(status:number,duration:number,now=Date.now(),context?:{method:string;route:string;requestId:string}){
 const route=context?.route;
 if(route&&/^\/(?:api\/)?(?:health|ready|observability\/(?:snapshot|history|product|mobile))\/?$/.test(route))return;
 samples.push({at:now,duration,status,...context});while(samples.length>10000||samples[0]?.at<now-windowMs)samples.shift();
}
/** The same bounded window, grouped by registered route templates, never actual URLs. */
export function routeMetrics(now=Date.now()){
 const rows=samples.filter(s=>s.at>=now-windowMs&&s.route&&s.method);
 const grouped=new Map<string,{method:string;route:string;durations:number[];errors5xx:number}>();
 for(const row of rows){const method=row.method!,route=row.route!,key=method+' '+route;const item=grouped.get(key)??{method,route,durations:[],errors5xx:0};item.durations.push(row.duration);if(row.status>=500)item.errors5xx++;grouped.set(key,item);}
 return [...grouped.values()].map(({method,route,durations,errors5xx})=>{durations.sort((a,b)=>a-b);return {method,route,requests:durations.length,errors5xx,p95Ms:durations[Math.max(0,Math.ceil(durations.length*.95)-1)]??0};}).sort((a,b)=>b.errors5xx-a.errors5xx||b.requests-a.requests).slice(0,30);
}
export function recentServerErrors(now=Date.now()){
 return samples.filter(s=>s.at>=now-windowMs&&s.status>=500&&s.route&&s.method&&s.requestId).slice(-20).reverse().map(s=>({at:new Date(s.at).toISOString(),status:s.status,durationMs:s.duration,method:s.method,route:s.route,requestId:s.requestId}));
}
export function httpMetrics(now=Date.now()){
 const rows=samples.filter(s=>s.at>=now-windowMs),durations=rows.map(s=>s.duration).sort((a,b)=>a-b);
 return {windowSeconds:300,requests:rows.length,errors5xx:rows.filter(s=>s.status>=500).length,p95Ms:durations[Math.max(0,Math.ceil(durations.length*.95)-1)]??0};
}
export type ResourceSample={rssMb:number;heapUsedMb:number;eventLoopUtilization:number;uptimeSeconds:number};
let lastLoop=performance.eventLoopUtilization();
export function resourceSample():ResourceSample{
 const memory=process.memoryUsage(),current=performance.eventLoopUtilization();
 const utilization=performance.eventLoopUtilization(current,lastLoop).utilization;lastLoop=current;
 return {rssMb:Math.round(memory.rss/1048576),heapUsedMb:Math.round(memory.heapUsed/1048576),eventLoopUtilization:Number(utilization.toFixed(3)),uptimeSeconds:Math.floor(process.uptime())};
}
export function alertsFor(metrics:ReturnType<typeof httpMetrics>,ready:boolean,backlog:number,resources?:ResourceSample,rssLimit=512){
 return [...(!ready?['DB_UNAVAILABLE']:[]),...(metrics.requests>=10&&metrics.errors5xx/metrics.requests>=.05?['HTTP_5XX_RATE']:[]),...(metrics.requests>=10&&metrics.p95Ms>=1000?['HTTP_LATENCY']:[]),...(backlog>=100?['PUSH_BACKLOG']:[]),...(resources&&resources.rssMb>=rssLimit?['PROCESS_MEMORY']:[]),...(resources&&resources.uptimeSeconds>=60&&resources.eventLoopUtilization>=.9?['EVENT_LOOP_BUSY']:[])];
}
const log=new Logger('OperationalMetrics');
let previous='',lastSent=0;
export function validAlertDestination(raw:string|undefined,secret:string|undefined){
 try{const url=new URL(raw??'');return url.protocol==='https:'&&!url.username&&!url.password&&!url.hash&&!!secret&&secret.length>=32;}catch{return false;}
}
export async function withDeadline<T>(task:Promise<T>,ms:number):Promise<T>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([task,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Probe timeout')),ms);})]);}finally{if(timer)clearTimeout(timer);}
}
export async function monitorTick(db:DataSource){
 let ready=true,backlog=0;
 try{const [row]=await withDeadline(db.query("SELECT COUNT(*) total FROM notification_jobs WHERE status='pending' AND scheduled_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 5 MINUTE)"),3000);backlog=Number(row.total);}
 catch{ready=false;}
 const metrics=httpMetrics(),resources=resourceSample(),alerts=alertsFor(metrics,ready,backlog,resources,Number(process.env.OPERATIONS_RSS_LIMIT_MB??512)),message={event:'operational_metrics',metrics,resources,ready,backlog,alerts};
 log.log(JSON.stringify(message));
 const url=process.env.OPERATIONS_WEBHOOK_URL,token=process.env.OPERATIONS_WEBHOOK_SECRET;
 if(!alerts.length){previous='';return;}
 const signature=alerts.join(',');
 if(!url||!token||!validAlertDestination(url,token)||(previous===signature&&Date.now()-lastSent<900000))return;
 try{const r=await fetch(url,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(message),signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();previous=signature;lastSent=Date.now();}
 catch{log.warn('Operational alert delivery failed');}
}

