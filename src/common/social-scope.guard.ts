import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

/** The public MVP is reading-only. Social may be exercised in isolated QA only. */
export function socialEnabled(env: NodeJS.ProcessEnv): boolean {
  if (env.NODE_ENV === 'test') return env.SOCIAL_ENABLED !== 'false';
  if (['staging','production'].includes(env.APP_ENV??'')) return env.SOCIAL_ENABLED==='true'&&env.CLUBS_MODERATION_READY==='true';
  if (env.APP_ENV !== 'development' || env.SOCIAL_ENABLED !== 'true') return false;
  if (env.NODE_ENV === 'production') return env.DB_HOST === '127.0.0.1' && (
    /^readingapp_fs[a-z0-9_]+$/i.test(env.DB_NAME ?? '') ||
    (env.DB_NAME === 'readingapp_local_dev' && env.DB_PORT === '33316')
  );
  return true;
}

export function socialActionAllowed(controller: string, handler: string, body: Record<string, unknown> = {}): boolean {
  switch (controller) {
    case 'FeedController': return false;
    case 'ClubsController': return ['findMine', 'transfer'].includes(handler);
    case 'GamificationController': return ['profile','readingRanking','setRankingParticipation'].includes(handler);
    case 'UsersController': return handler !== 'setPrivacy' || body.publicProfile === false;
    case 'InsightsController':
    case 'ReviewsController': return handler !== 'setVisibility' || body.isPublic === false;
    default: return true;
  }
}

/** Community is paused even in local club QA. Historical QA may opt in explicitly. */
export function communityActionAllowed(controller:string,handler:string,body:Record<string,unknown>={}):boolean {
  if(controller==='FeedController')return false;
  if(controller==='GamificationController'&&['publicProfile','leaderboard'].includes(handler))return false;
  if(controller==='UsersController'&&handler==='setPrivacy')return body.publicProfile===false;
  if(['InsightsController','ReviewsController'].includes(controller)&&handler==='setVisibility')return body.isPublic===false;
  return true;
}

@Injectable()
export class SocialScopeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ body?: Record<string, unknown> }>();
    const controller=context.getClass().name,handler=context.getHandler().name;
    const social=socialEnabled(process.env);
    if(!(social&&process.env.APP_ENV==='development'&&process.env.COMMUNITY_ENABLED==='true')&&!communityActionAllowed(controller,handler,request.body))throw new ForbiddenException('Comunidade temporariamente indisponivel.');
    if (social||socialActionAllowed(controller,handler,request.body)) return true;
    throw new ForbiddenException('Recurso social indisponível nesta versão.');
  }
}


