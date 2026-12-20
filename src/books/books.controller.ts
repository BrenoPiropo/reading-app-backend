import { AuthenticatedRequest } from '../common/authenticated-request';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Request } from '@nestjs/common';
import { readingMetrics } from './reading-metrics';
import { publicBook } from './book-response';
import { Book } from './entities/book.entity';
import { BooksService } from './books.service';
import { CreateBookDto } from './dto/create-book.dto';
import { UpdateBookDto } from './dto/update-book.dto';
import { AddExternalBookDto } from './dto/add-external-book.dto';

@Controller('books')
export class BooksController {
  constructor(private readonly booksService: BooksService) {}
  @Post() async create(@Request() req:AuthenticatedRequest, @Body() dto: CreateBookDto) { return publicBook(await this.booksService.create(dto, req.user.id)); }
  @Post('external') async addExternal(@Request() req:AuthenticatedRequest, @Body() dto: AddExternalBookDto) { return publicBook(await this.booksService.upsertAndAddToShelf(dto, req.user.id)); }
  @Get() async findAll(@Request() req:AuthenticatedRequest) { return (await this.booksService.findAll(req.user.id)).map(withMetrics); }
  @Get('stats') stats(@Request() req:AuthenticatedRequest){return this.booksService.shelfStats(req.user.id);}
  @Get('page') shelfPage(@Request() req:AuthenticatedRequest,@Query('limit') limit?:string,@Query('cursor') cursor?:string,@Query('q') q?:string,@Query('status') status?:string){return this.booksService.shelfPage(req.user.id,limit,cursor,q,status);}
  @Get(':id/summary') summary(@Request() req:AuthenticatedRequest,@Param('id',ParseIntPipe) id:number){return this.booksService.bookSummary(id,req.user.id);}
  @Get(':id') async findOne(@Request() req:AuthenticatedRequest, @Param('id', ParseIntPipe) id: number) { return withMetrics(await this.booksService.findOne(id, req.user.id)); }
  @Patch(':id') async update(@Request() req:AuthenticatedRequest, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBookDto) { return publicBook(await this.booksService.update(id, dto, req.user.id)); }
  @Delete(':id') remove(@Request() req:AuthenticatedRequest, @Param('id', ParseIntPipe) id: number) { return this.booksService.remove(id, req.user.id); }
}

function withMetrics(book: Book) { return { ...publicBook(book), readingMetrics: readingMetrics(book.totalPages, book.currentPage, book.sessions) }; }


