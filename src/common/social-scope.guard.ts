import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

/** The public MVP is reading-only. Social may be exercised in isolated QA only. */
export function socialEnabled(env: NodeJS.ProcessEnv): boolean {
  if (env.NODE_ENV === 'test') return env.SOCIAL_ENABLED !== 'false';
  if (env.APP_ENV !== 'development' || env.SOCIAL_ENABLED !== 'true') return false;
  if (env.NODE_ENV === 'production') return env.DB_HOST === '127.0.0.1' && /^readingapp_fs[a-z0-9_]+$/i.test(env.DB_NAME ?? '');
  return true;
}

export function socialActionAllowed(controller: string, handler: string, body: Record<string, unknown> = {}): boolean {
  switch (controller) {
    case 'FeedController': return false;
    case 'ClubsController': return ['findMine', 'transfer'].includes(handler);
    case 'GamificationController': return handler === 'profile';
    case 'UsersController': return handler !== 'setPrivacy' || body.publicProfile === false;
    case 'InsightsController':
    case 'ReviewsController': return handler !== 'setVisibility' || body.isPublic === false;
    default: return true;
  }
}

@Injectable()
export class SocialScopeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (socialEnabled(process.env)) return true;
    const request = context.switchToHttp().getRequest<{ body?: Record<string, unknown> }>();
    if (socialActionAllowed(context.getClass().name, context.getHandler().name, request.body)) return true;
    throw new ForbiddenException('Recurso social indisponível nesta versão.');
  }
}


