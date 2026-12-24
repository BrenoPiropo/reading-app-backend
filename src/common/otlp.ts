import {randomBytes} from 'node:crypto';
import {Logger} from '@nestjs/common';
type Attribute={key:string;value:{stringValue:string}|{intValue:string}};
type Span={traceId:string;spanId:string;name:string;kind:number;startTimeUnixNano:string;endTimeUnixNano:string;attributes:Attribute[];status:{code:number}};
const queue:Span[]=[];let sending=false;
const log=new Logger('OTLP');
function endpoint(){try{const u=new URL(process.env.OBSERVABILITY_OTLP_URL??'');return u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&!u.search&&u.pathname.endsWith('/v1/traces')?u.href:null;}catch{return null;}}
export function startTrace(){
 const traceId=randomBytes(16).toString('hex'),spanId=randomBytes(8).toString('hex'),start=BigInt(Date.now())*1000000n,clock=process.hrtime.bigint();
 const sampled=!!endpoint()&&Math.random()<Math.min(1,Math.max(0,Number(process.env.OBSERVABILITY_TRACE_SAMPLE_RATE??'.1')||0));
 return {traceId,spanId,sampled,start,clock};
}
export function finishTrace(trace:ReturnType<typeof startTrace>,method:string,route:string,status:number){
 if(!trace.sampled||!endpoint())return;
 const span:Span={traceId:trace.traceId,spanId:trace.spanId,kind:2,name:method+' '+route,startTimeUnixNano:String(trace.start),endTimeUnixNano:String(trace.start+process.hrtime.bigint()-trace.clock),attributes:[{key:'http.request.method',value:{stringValue:method}},{key:'http.route',value:{stringValue:route}},{key:'http.response.status_code',value:{intValue:String(status)}}],status:{code:status>=500?2:0}};
 if(queue.length<256)queue.push(span);
}
export async function flushTraces(transport=fetch){
 const url=endpoint();if(!url||sending||!queue.length)return; sending=true;const spans=queue.splice(0,64);
 try{const token=process.env.OBSERVABILITY_OTLP_TOKEN;
 const response=await transport(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({resourceSpans:[{resource:{attributes:[{key:'service.name',value:{stringValue:'lethe-api'}}]},scopeSpans:[{scope:{name:'lethe.http'},spans}]}]}),signal:AbortSignal.timeout(5000)});
 if(!response.ok)throw Error();}catch{log.warn('Trace export unavailable');}finally{sending=false;}
}
