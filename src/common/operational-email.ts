import {Logger} from '@nestjs/common';
const log=new Logger('OperationalEmail');
let previous='',lastSent=0,lastAttempt=0;
export async function sendOperationalEmail(alerts:string[],transport=fetch,now=Date.now()){
 const key=process.env.OBSERVABILITY_EMAIL_KEY,from=process.env.OBSERVABILITY_EMAIL_FROM,to=process.env.OBSERVABILITY_EMAIL_TO;
 if(process.env.OBSERVABILITY_EMAIL_ENABLED!=='true'||!key||!from||!to||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to))return false;
 if(!alerts.length){previous='';return false;}
 const signature=[...alerts].sort().join(',');if((signature===previous&&now-lastSent<3600000)||now-lastAttempt<300000)return false;
 lastAttempt=now;
 try{const r=await transport('https://api.resend.com/emails',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({from,to:[to],subject:'Lethe: alerta operacional',text:'Alertas ativos: '+signature+'\nConsulte o painel administrativo.'}),signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();previous=signature;lastSent=now;return true;}catch{log.warn('Alert email delivery failed');return false;}
}
