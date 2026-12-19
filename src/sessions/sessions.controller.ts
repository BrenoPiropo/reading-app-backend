import { orderSessions } from '../books/history-order';
import { sessionView } from '../books/book-response';
import { Body, Controller, Delete, Get, Headers, Param, ParseIntPipe, Patch, Post, Request } from '@nestjs/common';
import { SessionsService } from './sessions.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
@Controller('sessions')
export class SessionsController {
  constructor(private readonly service: SessionsService) {}
  @Post() async create(@Request() req:any,@Body() dto:CreateSessionDto,@Headers("idempotency-key") key?:string){return sessionView(await this.service.create(dto,req.user.id,key))}
  @Get("streak") streak(@Request() req:any){return this.service.streak(req.user.id)}
  @Get('book/:bookId') async findAll(@Request() req:any,@Param('bookId',ParseIntPipe) id:number){return orderSessions(await this.service.findAllByBook(id,req.user.id)).map(sessionView)}
  @Get(':id') async findOne(@Request() req:any,@Param('id',ParseIntPipe) id:number){return sessionView(await this.service.findOne(id,req.user.id))}
  @Patch(':id') async update(@Request() req:any,@Param('id',ParseIntPipe) id:number,@Body() dto:UpdateSessionDto){return sessionView(await this.service.update(id,dto,req.user.id))}
  @Delete(':id') remove(@Request() req:any,@Param('id',ParseIntPipe) id:number){return this.service.remove(id,req.user.id)}
}
