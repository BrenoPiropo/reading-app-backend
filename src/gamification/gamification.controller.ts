import { AuthenticatedRequest } from '../common/authenticated-request';
import { Body, Controller, Get, Header, Param, ParseIntPipe, Patch, Query, Request } from '@nestjs/common';
import { GamificationService } from './gamification.service';
import { ReadingRankingParticipationDto } from './dto/reading-ranking.dto';
@Controller('gamification')
export class GamificationController {
  constructor(private readonly service:GamificationService){}
  @Get('profile') profile(@Request() request:AuthenticatedRequest){return this.service.profile(request.user.id)}
  @Header('Cache-Control','no-store') @Get('users/:userId/profile') publicProfile(@Param('userId',ParseIntPipe) userId:number){return this.service.publicProfile(userId)}
  @Header('Cache-Control','no-store') @Get('leaderboard') leaderboard(@Query('limit') limit?:string){return this.service.leaderboard(Number(limit)||20)}
  @Header('Cache-Control','no-store') @Get('reading-ranking') readingRanking(@Request() req:AuthenticatedRequest,@Query('limit') limit?:string,@Query('period') period?:string){return this.service.readingRanking(req.user.id,limit,period);}
  @Header('Cache-Control','no-store') @Patch('reading-ranking/participation') setRankingParticipation(@Request() req:AuthenticatedRequest,@Body() dto:ReadingRankingParticipationDto){return this.service.setRankingParticipation(req.user.id,dto.participating);}
}
