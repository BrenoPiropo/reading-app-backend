import { Body, Controller, Delete, ForbiddenException, Get, Header, Param, ParseIntPipe, Patch, Post, Query, Request, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import {Throttle} from '@nestjs/throttler';
import type {Response} from 'express';
import {AVATAR_MAX_BYTES,AvatarFile} from './profile-avatar';
import { AuthenticatedRequest } from '../common/authenticated-request';
import { DeleteUserDto } from './dto/delete-user.dto';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { ProfileVisibilityDto } from '../common/dto/visibility.dto';
import { ReadingGoalsDto } from './dto/reading-goals.dto';
import {ProfileSettingsDto} from './dto/profile-settings.dto';
import {ReaderReportDto} from './dto/reader-report.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private assertSelf(requestUserId: number, requestedId: number): void {
    if (requestUserId !== requestedId) throw new ForbiddenException('Você não pode acessar outra conta.');
  }

  @Header('Cache-Control','no-store')
  @Get('me/export') export(@Request() req:AuthenticatedRequest){return this.usersService.exportOwn(req.user.id);}
  @Header('Cache-Control','no-store')
  @Get('me/reading-goals') readingGoals(@Request() req:AuthenticatedRequest){return this.usersService.readingGoals(req.user.id);}
  @Header('Cache-Control','no-store')
  @Patch('me/reading-goals') saveReadingGoals(@Request() req:AuthenticatedRequest,@Body() dto:ReadingGoalsDto){return this.usersService.saveReadingGoals(req.user.id,dto);}
  @Header('Cache-Control','private, no-store')
  @Post('me/avatar')
  @Throttle({default:{limit:10,ttl:60000}})
  @UseInterceptors(FileInterceptor('file',{limits:{fileSize:AVATAR_MAX_BYTES,files:1,fields:0,parts:2}}))
  uploadAvatar(@Request() req:AuthenticatedRequest,@UploadedFile() file:AvatarFile){return this.usersService.uploadAvatar(req.user.id,file);}
  @Header('Cache-Control','private, no-store')
  @Get(':id/avatar')
  async avatar(@Request() req:AuthenticatedRequest,@Param('id',ParseIntPipe) id:number,@Res() res:Response){res.type('image/jpeg').set('X-Content-Type-Options','nosniff').send(await this.usersService.readAvatar(id,req.user.id));}
  @Header('Cache-Control','private, no-store')
  @Get(':id/profile')
  readerProfile(@Request() req:AuthenticatedRequest,@Param('id',ParseIntPipe) id:number){return this.usersService.readerProfile(id,req.user.id);}
  @Header('Cache-Control','private, no-store')
  @Get(':id/profile/books')
  readerShelf(@Request() req:AuthenticatedRequest,@Param('id',ParseIntPipe) id:number,@Query('status') status:string,@Query('cursor') cursor?:string){return this.usersService.readerShelf(id,req.user.id,status,cursor);}
  @Patch('me/profile-visibility')
  setReadingProfileVisibility(@Request() req:AuthenticatedRequest,@Body() dto:ProfileVisibilityDto){return this.usersService.setReadingProfileVisibility(req.user.id,dto.publicProfile);}
  @Patch('me/profile-settings')
  saveProfileSettings(@Request() req:AuthenticatedRequest,@Body() dto:ProfileSettingsDto){return this.usersService.saveProfileSettings(req.user.id,dto);}
  @Header('Cache-Control','private, no-store') @Get('me/blocks')
  blockedReaders(@Request() req:AuthenticatedRequest){return this.usersService.blockedReaders(req.user.id);}
  @Post(':id/block') blockReader(@Request() req:AuthenticatedRequest,@Param('id',ParseIntPipe) id:number){return this.usersService.blockReader(req.user.id,id);}
  @Delete(':id/block') unblockReader(@Request() req:AuthenticatedRequest,@Param('id',ParseIntPipe) id:number){return this.usersService.unblockReader(req.user.id,id);}
  @Post(':id/report') reportReader(@Request() req:AuthenticatedRequest,@Param('id',ParseIntPipe) id:number,@Body() dto:ReaderReportDto){return this.usersService.reportReader(req.user.id,id,dto);}
  @Get(':id')
  findOne(@Request() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number) {
    this.assertSelf(req.user.id, id);
    return this.usersService.findOne(id);
  }

  @Patch('me/privacy')
  setPrivacy(@Request() req: AuthenticatedRequest, @Body() dto: ProfileVisibilityDto) {
    return this.usersService.setPrivacy(req.user.id, dto.publicProfile);
  }

  @Patch(':id')
  update(@Request() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto) {
    this.assertSelf(req.user.id, id);
    return this.usersService.update(id, dto);
  }

  @Delete(':id')
  @Throttle({default:{limit:3,ttl:60000}})
  remove(@Request() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number,@Body() dto:DeleteUserDto) {
    this.assertSelf(req.user.id, id);
    return this.usersService.remove(id,dto.currentPassword);
  }
}
