import { Injectable } from '@nestjs/common';
export interface ExpoOutcome {status:'ok'|'error';id?:string;details?:{error?:string}}
@Injectable()
export class ExpoPushProvider {
  private async post(path:string,body:unknown){
    const response=await fetch('https://exp.host/--/api/v2/push/'+path,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','Accept':'application/json',...(process.env.EXPO_ACCESS_TOKEN?{Authorization:'Bearer '+process.env.EXPO_ACCESS_TOKEN}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error('HTTP_'+response.status);
    const result=await response.json();
    if(result.errors?.length||!result.data)throw new Error('PROVIDER_RESPONSE_ERROR');
    return result.data;
  }
  async send(token:string):Promise<ExpoOutcome>{
    // No private book, club or account details in a notification that may arrive after logout.
    const data=await this.post('send',[{to:token,title:'Lethe',body:'Voce tem uma novidade. Abra o aplicativo para conferir.',sound:'default',channelId:'readingapp'}]);
    if(!Array.isArray(data)||data.length!==1||!['ok','error'].includes(data[0]?.status))throw new Error('INVALID_TICKET');
    return data[0];
  }
  async receipt(id:string):Promise<ExpoOutcome|undefined>{const data=await this.post('getReceipts',{ids:[id]});return data[id];}
}
