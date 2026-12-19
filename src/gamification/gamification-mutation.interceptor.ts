import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { mergeMap } from 'rxjs';
import { GamificationService } from './gamification.service';
@Injectable()
export class GamificationMutationInterceptor implements NestInterceptor {
  private readonly logger=new Logger(GamificationMutationInterceptor.name);
  constructor(private readonly service:GamificationService){}
  intercept(context:ExecutionContext,next:CallHandler){
    const req=context.switchToHttp().getRequest();
    if(!req.user?.id||!['POST','PATCH','DELETE'].includes(req.method)||!/^\/(api\/)?(books|sessions|insights|reviews)(\/|$)/.test(req.path))return next.handle();
    return next.handle().pipe(mergeMap(async result=>{try{await this.service.synchronize(req.user.id);}catch{this.logger.warn('XP projection deferred to reconciliation');}return result;}));
  }
}
