import { Body, Controller, Delete, Get, Header, Param, Patch, Post, Request, UseGuards } from '@nestjs/common';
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

  @Header('Cache-Control', 'no-store')
  @Get()
  findPublic() { return this.service.findPublic(); }

  @Header('Cache-Control', 'no-store')
  @Get('mine')
  findMine(@Request() request: any) { return this.service.findForUser(request.user.id); }

  @Post()
  create(@Request() request: any, @Body() dto: CreateClubDto) {
    return this.service.create(dto, request.user.id);
  }

  @Post(':id/join')
  joinPublic(@Request() request: any, @Param('id') id: string) {
    return this.service.joinPublic(id, request.user.id);
  }

  @Post('join-private')
  join(@Request() request: any, @Body() dto: JoinPrivateClubDto) {
    return this.service.joinPrivateClub(dto.inviteCode, request.user.id);
  }

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/invite/rotate')
  rotateInvite(@Request() req:any, @Param('clubId') clubId:string) { return this.service.manageInvite(clubId, req.user.id, true); }

  @UseGuards(ClubLeaderGuard)
  @Delete(':clubId/invite')
  revokeInvite(@Request() req:any, @Param('clubId') clubId:string) { return this.service.manageInvite(clubId, req.user.id, false); }

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/books')
  addBook(@Request() request:any,@Param('clubId') clubId:string,@Body() dto:CreateClubBookDto){return this.service.addBook(clubId,dto,request.user.id);}

  @UseGuards(ClubMemberGuard)
  @Patch(':clubId/progress')
  progress(@Request() request:any,@Param('clubId') clubId:string,@Body() dto:UpdateReadingProgressDto){return this.service.updateProgress(clubId,request.user.id,dto.currentPage);}
  @UseGuards(ClubLeaderGuard)
  @Patch(':clubId')
  update(@Request() request:any,@Param('clubId') clubId: string, @Body() dto: UpdateClubDto) { return this.service.update(clubId, dto, request.user.id); }

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/authorize-reading')
  authorize(@Request() request:any,@Param('clubId') clubId: string) { return this.service.authorizeReading(clubId, request.user.id); }

  @UseGuards(ClubMemberGuard)
  @Post(':clubId/goals/:goalId/complete')
  completeGoal(@Request() request: any, @Param('clubId') clubId: string, @Param('goalId') goalId: string) { return this.service.completeGoal(clubId, goalId, request.user.id); }

  @UseGuards(ClubMemberGuard)
  @Header('Cache-Control', 'no-store')
  @Get(':clubId/messages')
  messages(@Request() request: any, @Param('clubId') clubId: string) { return this.service.getMessages(clubId, request.user.id); }

  @UseGuards(ClubMemberGuard)
  @Post(':clubId/messages')
  message(@Request() request: any, @Param('clubId') clubId: string, @Body() dto: CreateMessageDto) { return this.service.createMessage(clubId, request.user.id, dto.content); }
  @UseGuards(ClubMemberGuard)
  @Header('Cache-Control', 'no-store')
  @Get(':id')
  find(@Request() request:any,@Param('id') id: string) {
    return this.service.findOneForMember(id,request.user.id);
  }

  @UseGuards(ClubMemberGuard)
  @Header('Cache-Control', 'no-store')
  @Get(':clubId/goals/:goalId/completed')
  completed(@Request() request:any,@Param('clubId') clubId: string, @Param('goalId') goalId: string) {
    return this.service.getCompletedGoalUsers(clubId, goalId, request.user.id);
  }

  @UseGuards(ClubLeaderGuard)
  @Delete(':clubId/members/:memberId')
  remove(@Request() request:any,@Param('clubId') clubId: string, @Param('memberId') memberId: string) {
    return this.service.removeMember(clubId, memberId, request.user.id);
  }

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/meetings')
  meeting(@Request() request:any,@Param('clubId') clubId: string, @Body() dto: CreateMeetingDto) {
    return this.service.createMeeting(clubId, dto, request.user.id);
  }

  @UseGuards(ClubLeaderGuard)
  @Post(':clubId/goals')
  goal(@Request() request:any,@Param('clubId') clubId: string, @Body() dto: CreateGoalDto) {
    return this.service.createGoal(clubId, dto, request.user.id);
  }
}
