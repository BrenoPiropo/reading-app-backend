import { AuthenticatedRequest } from '../common/authenticated-request';
import { orderSessions } from '../books/history-order';
import { sessionView } from '../books/book-response';
import { Body, Controller, Delete, Get, Headers, Param, ParseIntPipe, Patch, Post, Query, Request } from '@nestjs/common';
import { SessionsService } from './sessions.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
@Controller('sessions')
export class SessionsController {
  constructor(private readonly service: SessionsService) {}
  @Post() async create(@Request() req:AuthenticatedRequest,@Body() dto:CreateSessionDto,@Headers("idempotency-key") key?:string){return sessionView(await this.service.create(dto,req.user.id,key))}
  @Get("streak") streak(@Request() req:AuthenticatedRequest){return this.service.streak(req.user.id)}
  @Get('book/:bookId/page') async page(@Request() req:AuthenticatedRequest,@Param('bookId',ParseIntPipe) id:number,@Query('limit') limit?:string,@Query('cursor') cursor?:string,@Query('date') date?:string,@Query('page') page?:string){const result=await this.service.pageByBook(id,req.user.id,limit,cursor,date,page);return {...result,items:result.items.map(sessionView)};}
  @Get('book/:bookId') async findAll(@Request() req:AuthenticatedRequest,@Param('bookId',ParseIntPipe) id:number){return orderSessions(await this.service.findAllByBook(id,req.user.id)).map(sessionView)}
  @Get(':id') async findOne(@Request() req:AuthenticatedRequest,@Param('id',ParseIntPipe) id:number){return sessionView(await this.service.findOne(id,req.user.id))}
  @Patch(':id') async update(@Request() req:AuthenticatedRequest,@Param('id',ParseIntPipe) id:number,@Body() dto:UpdateSessionDto){return sessionView(await this.service.update(id,dto,req.user.id))}
  @Delete(':id') remove(@Request() req:AuthenticatedRequest,@Param('id',ParseIntPipe) id:number){return this.service.remove(id,req.user.id)}
}
