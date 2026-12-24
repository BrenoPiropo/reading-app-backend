import {startTrace,finishTrace} from './otlp';
import {observeHttp} from './operational-metrics';
import { ArgumentsHost,Catch,ExceptionFilter,HttpException,Logger } from '@nestjs/common';
import type {Request,Response,NextFunction} from 'express';
import {randomUUID} from 'crypto';
export function requestEvent(method:string,status:number,durationMs:number,route:unknown,requestId:string){
 // Only registered route templates, never raw URLs or query parameters.
 const safeRoute=typeof route==='string'&&/^\/[a-zA-Z0-9_:/-]*$/.test(route)?route:'unmatched';
 return {event:'http_request',requestId,method,status,route:safeRoute,durationMs:Math.max(0,Math.round(durationMs))};
}
const logger=new Logger('HTTP');
export function requestTelemetry(req:Request,res:Response,next:NextFunction){
 const trace=startTrace();const id=randomUUID(),start=process.hrtime.bigint();res.setHeader('X-Request-Id',id);
 res.once('finish',()=>{
  const event=requestEvent(req.method,res.statusCode,Number(process.hrtime.bigint()-start)/1e6,req.route?.path,id);
  finishTrace(trace,event.method,event.route,event.status);
  observeHttp(event.status,event.durationMs,Date.now(),{method:event.method,route:event.route,requestId:event.requestId});
  if(event.status>=500||event.durationMs>=1000)logger.warn(JSON.stringify({...event,traceId:trace.traceId}));else logger.log(JSON.stringify({...event,traceId:trace.traceId}));
 });
 next();
}
@Catch()
export class SafeExceptionFilter implements ExceptionFilter{
 catch(error:unknown,host:ArgumentsHost){
  const res=host.switchToHttp().getResponse<Response>();
  if(res.headersSent)return;
  // Express body-parser failures are not Nest HttpExceptions. Never echo the rejected body.
  if(error&&typeof error==='object'&&'type' in error){
   if(error.type==='entity.too.large'){res.status(413).json({statusCode:413,message:'Payload too large'});return;}
   if(error.type==='entity.parse.failed'){res.status(400).json({statusCode:400,message:'Invalid request body'});return;}
  }
  if(error instanceof HttpException&&error.getStatus()<500){
   const status=error.getStatus(),body=error.getResponse();res.status(status).json(typeof body==='string'?{statusCode:status,message:body}:body);return;
  }
  // Do not print SQL errors, stack traces, request bodies, JWTs, identifiers or input.
  const status=error instanceof HttpException?error.getStatus():500;
  res.status(status).json({statusCode:status,message:status===503?'Service unavailable':'Internal server error'});
 }
}
