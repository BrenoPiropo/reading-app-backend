import { socialEnabled } from '../common/social-scope.guard';
import { AuthenticatedRequest } from '../common/authenticated-request';
import { Body, Controller, Delete, ParseUUIDPipe, Get, Header, Param, Patch, Post, Query, Headers, Request, UseGuards, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { UploadClubCoverDto } from './dto/upload-club-cover.dto';
import { ClubsService } from './clubs.service';
import { CreateClubDto } from './dto/create-club.dto';
import { JoinPrivateClubDto } from './dto/join-private-club.dto';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { CreateGoalDto } from './dto/create-goal.dto';
import { UpdateClubDto } from './dto/update-club.dto';
import { CreateClubBookDto } from './dto/create-club-book.dto';
import { UpdateReadingProgressDto } from './dto/update-reading-progress.dto';
import { CreateMessageDto } from './dto/create-message.dto';
import { ClubLeaderGuard } from './guards/club-leader.guard';
import { ClubMemberGuard } from './guards/club-member.guard';

@Controller('clubs')
export class ClubsController {
  constructor(private readonly service: ClubsService) {}

  @Header('Cache-Control','no-store')
  @Get('page') publicPage(@Request() req:AuthenticatedRequest,@Query('limit') limit?:string,@Query('cursor') cursor?:string){return this.service.listPage(null,limit,cursor,req.user.id);}
  @Header('Cache-Control','no-store')
  @Get('mine/page') minePage(@Request() req:AuthenticatedRequest,@Query('limit') limit?:string,@Query('cursor') cursor?:string){return this.service.listPage(req.user.id,limit,cursor);}
  @Header('Cache-Control', 'no-store')
  @Get()
  findPublic(@Request() req:AuthenticatedRequest) { return this.service.findPublic(req.user.id); }

  @Header('Cache-Control', 'no-store')
  @Get('mine')
  async findMine(@Request() request:AuthenticatedRequest) {
    const clubs = await this.service.findForUser(request.user.id);
    if (socialEnabled(process.env)) return clubs;
    return clubs.filter(club => club.members.some(member => member.userId === request.user.id && member.role === 'LEADER'))
      .map(club => ({id:club.id,name:club.name,members:club.members.map(member=>({id:member.id,userId:member.userId,role:member.role,user:member.user}))}));
  }

  @Post()
  create(@Request() request:AuthenticatedRequest, @Body() dto: CreateClubDto) {
    return this.service.create(dto, request.user.id);
  }

  @Post(':id/join')
  joinPublic(@Request() request:AuthenticatedRequest, @Param('id') id: string) {
    return this.service.joinPublic(id, request.user.id);
  }

  @Post('join-private')
  join(@Request() request:AuthenticatedRequest, @Body() dto: JoinPrivateClubDto) {
    return this.service.joinPrivateClub(dto.inviteCode, request.user.id);
  }

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/invite/rotate')
  rotateInvite(@Request() req:AuthenticatedRequest, @Param('clubId') clubId:string) { return this.service.manageInvite(clubId, req.user.id, true); }

  @UseGuards(ClubLeaderGuard)
  @Delete(':clubId/invite')
  revokeInvite(@Request() req:AuthenticatedRequest, @Param('clubId') clubId:string) { return this.service.manageInvite(clubId, req.user.id, false); }

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/books')
  addBook(@Request() request:AuthenticatedRequest,@Param('clubId') clubId:string,@Body() dto:CreateClubBookDto,@Headers("idempotency-key") key?:string){return this.service.addBook(clubId,dto,request.user.id,key);}

  @UseGuards(ClubMemberGuard)
  @Patch(':clubId/progress')
  progress(@Request() request:AuthenticatedRequest,@Param('clubId') clubId:string,@Body() dto:UpdateReadingProgressDto){return this.service.updateProgress(clubId,request.user.id,dto.currentPage);}
  @UseGuards(ClubLeaderGuard)
  @Patch(':clubId')
  update(@Request() request:AuthenticatedRequest,@Param('clubId') clubId: string, @Body() dto: UpdateClubDto) { return this.service.update(clubId, dto, request.user.id); }

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/cover')
  @Throttle({default:{limit:10,ttl:60000}})
  uploadCover(@Request() req:AuthenticatedRequest,@Param('clubId',ParseUUIDPipe) clubId:string,@Body() dto:UploadClubCoverDto){return this.service.uploadCover(clubId,req.user.id,dto.imageBase64);}

  @Header('Cache-Control','private, no-store')
  @Get(':clubId/cover')
  async cover(@Request() req:AuthenticatedRequest,@Param('clubId',ParseUUIDPipe) clubId:string,@Res() res:Response){res.type('image/jpeg').set('Cache-Control','private, no-store').send(await this.service.readCover(clubId,req.user.id));}

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/authorize-reading')
  authorize(@Request() request:AuthenticatedRequest,@Param('clubId') clubId: string) { return this.service.authorizeReading(clubId, request.user.id); }

  @UseGuards(ClubMemberGuard)
  @Post(':clubId/goals/:goalId/complete')
  completeGoal(@Request() request:AuthenticatedRequest, @Param('clubId') clubId: string, @Param('goalId') goalId: string) { return this.service.completeGoal(clubId, goalId, request.user.id); }

  @UseGuards(ClubMemberGuard)
  @Header('Cache-Control', 'no-store')
  @Get(':clubId/messages/page')
  messagesPage(@Request() request:AuthenticatedRequest,@Param('clubId') clubId:string,@Query('limit') limit?:string,@Query('cursor') cursor?:string){return this.service.pageMessages(clubId,request.user.id,limit,cursor);}
  @UseGuards(ClubMemberGuard)
  @Header('Cache-Control','no-store')
  @Get(':clubId/messages')
  messages(@Request() request:AuthenticatedRequest, @Param('clubId') clubId: string) { return this.service.getMessages(clubId, request.user.id); }

  @UseGuards(ClubMemberGuard)
  @Post(':clubId/messages')
  message(@Request() request:AuthenticatedRequest, @Param('clubId') clubId: string, @Body() dto: CreateMessageDto) { return this.service.createMessage(clubId, request.user.id, dto.content); }
  @UseGuards(ClubMemberGuard)
  @Header('Cache-Control', 'no-store')
  @Get(':id')
  find(@Request() request:AuthenticatedRequest,@Param('id') id: string) {
    return this.service.findOneForMember(id,request.user.id);
  }

  @UseGuards(ClubMemberGuard)
  @Header('Cache-Control', 'no-store')
  @Get(':clubId/goals/:goalId/completed')
  completed(@Request() request:AuthenticatedRequest,@Param('clubId') clubId: string, @Param('goalId') goalId: string) {
    return this.service.getCompletedGoalUsers(clubId, goalId, request.user.id);
  }

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/leadership/:memberId')
  transfer(@Request() req:AuthenticatedRequest,@Param('clubId',ParseUUIDPipe) clubId:string,@Param('memberId',ParseUUIDPipe) memberId:string){return this.service.transferLeadership(clubId,req.user.id,memberId);}

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/members/:memberId/promote')
  promote(@Request() req:AuthenticatedRequest,@Param('clubId',ParseUUIDPipe) clubId:string,@Param('memberId',ParseUUIDPipe) memberId:string){return this.service.promoteMember(clubId,req.user.id,memberId);}

  @UseGuards(ClubLeaderGuard)
  @Delete(':clubId/members/:memberId')
  remove(@Request() request:AuthenticatedRequest,@Param('clubId') clubId: string, @Param('memberId') memberId: string) {
    return this.service.removeMember(clubId, memberId, request.user.id);
  }

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/meetings')
  meeting(@Request() request:AuthenticatedRequest,@Param('clubId') clubId: string, @Body() dto: CreateMeetingDto) {
    return this.service.createMeeting(clubId, dto, request.user.id);
  }

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/goals')
  goal(@Request() request:AuthenticatedRequest,@Param('clubId') clubId: string, @Body() dto: CreateGoalDto) {
    return this.service.createGoal(clubId, dto, request.user.id);
  }
}
