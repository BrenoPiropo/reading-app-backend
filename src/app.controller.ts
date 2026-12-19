import { Get, Controller, Optional, ServiceUnavailableException } from '@nestjs/common';
import {DataSource} from 'typeorm';
import { AppService } from './app.service';
import { Public } from './auth/decorators/public.decorator';

@Controller()
export class AppController {
 constructor(private readonly appService:AppService,@Optional() private readonly db?:DataSource){}
 @Public() @Get() getHello():string{return this.appService.getHello();}
 @Public() @Get('health') health(){return {status:'ok',timestamp:new Date().toISOString()};}
 @Public() @Get('ready') async readiness(){
  if(!this.db?.isInitialized)throw new ServiceUnavailableException();
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
   await Promise.race([this.db.query('SELECT 1'),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),2000);})]);
   return {status:'ready'};
  }catch{throw new ServiceUnavailableException();}
  finally{if(timer)clearTimeout(timer);}
 }
}
