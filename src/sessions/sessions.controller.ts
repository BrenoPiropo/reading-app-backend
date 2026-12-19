import { Body, Controller, Delete, Get, Headers, Param, ParseIntPipe, Patch, Post, Request } from '@nestjs/common';
import { SessionsService } from './sessions.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
@Controller('sessions')
export class SessionsController {
  constructor(private readonly service: SessionsService) {}
  @Post() create(@Request() req:any,@Body() dto:CreateSessionDto,@Headers("idempotency-key") key?:string){return this.service.create(dto,req.user.id,key)}
  @Get("streak") streak(@Request() req:any){return this.service.streak(req.user.id)}
  @Get('book/:bookId') findAll(@Request() req:any,@Param('bookId',ParseIntPipe) id:number){return this.service.findAllByBook(id,req.user.id)}
  @Get(':id') findOne(@Request() req:any,@Param('id',ParseIntPipe) id:number){return this.service.findOne(id,req.user.id)}
  @Patch(':id') update(@Request() req:any,@Param('id',ParseIntPipe) id:number,@Body() dto:UpdateSessionDto){return this.service.update(id,dto,req.user.id)}
  @Delete(':id') remove(@Request() req:any,@Param('id',ParseIntPipe) id:number){return this.service.remove(id,req.user.id)}
}
