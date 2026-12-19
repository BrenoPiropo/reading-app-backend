import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Request } from '@nestjs/common';
import { readingMetrics } from './reading-metrics';
import { Book } from './entities/book.entity';
import { BooksService } from './books.service';
import { CreateBookDto } from './dto/create-book.dto';
import { UpdateBookDto } from './dto/update-book.dto';
import { AddExternalBookDto } from './dto/add-external-book.dto';

@Controller('books')
export class BooksController {
  constructor(private readonly booksService: BooksService) {}
  @Post() async create(@Request() req: any, @Body() dto: CreateBookDto) { return publicBook(await this.booksService.create(dto, req.user.id)); }
  @Post('external') async addExternal(@Request() req: any, @Body() dto: AddExternalBookDto) { return publicBook(await this.booksService.upsertAndAddToShelf(dto, req.user.id)); }
  @Get() async findAll(@Request() req: any) { return (await this.booksService.findAll(req.user.id)).map(withMetrics); }
  @Get(':id') async findOne(@Request() req: any, @Param('id', ParseIntPipe) id: number) { return withMetrics(await this.booksService.findOne(id, req.user.id)); }
  @Patch(':id') async update(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBookDto) { return publicBook(await this.booksService.update(id, dto, req.user.id)); }
  @Delete(':id') remove(@Request() req: any, @Param('id', ParseIntPipe) id: number) { return this.booksService.remove(id, req.user.id); }
}

function withMetrics(book: Book) { return { ...publicBook(book), readingMetrics: readingMetrics(book.totalPages, book.currentPage, book.sessions) }; }

function publicBook(book: Book) { const result = { ...book }; delete result.manualKey; return result; }
