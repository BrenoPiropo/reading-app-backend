import { AuthenticatedRequest } from '../common/authenticated-request';
import { Controller, Get, Header, Param, ParseIntPipe, Query, Request } from '@nestjs/common';
import { GamificationService } from './gamification.service';
@Controller('gamification')
export class GamificationController {constructor(private readonly service:GamificationService){} @Get('profile') profile(@Request() request:AuthenticatedRequest){return this.service.profile(request.user.id)} @Header('Cache-Control','no-store') @Get('users/:userId/profile') publicProfile(@Param('userId',ParseIntPipe) userId:number){return this.service.publicProfile(userId)} @Header('Cache-Control','no-store') @Get('leaderboard') leaderboard(@Query('limit') limit?:string){return this.service.leaderboard(Number(limit)||20)}}
