import { Controller, Get, Param, ParseIntPipe, Query, Request } from '@nestjs/common';
import { GamificationService } from './gamification.service';
@Controller('gamification')
export class GamificationController {constructor(private readonly service:GamificationService){} @Get('profile') profile(@Request() request:any){return this.service.profile(request.user.id)} @Get('users/:userId/profile') publicProfile(@Param('userId',ParseIntPipe) userId:number){return this.service.publicProfile(userId)} @Get('leaderboard') leaderboard(@Query('limit') limit?:string){return this.service.leaderboard(Number(limit)||20)}}
