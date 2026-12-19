import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ClubsService } from '../clubs.service';

@Injectable()
export class ClubMemberGuard implements CanActivate {
  constructor(private readonly clubs: ClubsService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const clubId = request.params?.clubId || request.params?.id;
    if (!request.user?.id || !clubId) throw new ForbiddenException('Identificação autenticada ausente.');
    await this.clubs.assertMember(clubId, Number(request.user.id));
    return true;
  }
}
