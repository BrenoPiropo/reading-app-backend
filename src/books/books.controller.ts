import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Request } from '@nestjs/common';
import { BooksService } from './books.service';
import { CreateBookDto } from './dto/create-book.dto';
import { UpdateBookDto } from './dto/update-book.dto';
import { AddExternalBookDto } from './dto/add-external-book.dto';

@Controller('books')
export class BooksController {
  constructor(private readonly booksService: BooksService) {}
  @Post() create(@Request() req: any, @Body() dto: CreateBookDto) { return this.booksService.create(dto, req.user.id); }
  @Post('external') addExternal(@Request() req: any, @Body() dto: AddExternalBookDto) { return this.booksService.upsertAndAddToShelf(dto, req.user.id); }
  @Get() findAll(@Request() req: any) { return this.booksService.findAll(req.user.id); }
  @Get(':id') findOne(@Request() req: any, @Param('id', ParseIntPipe) id: number) { return this.booksService.findOne(id, req.user.id); }
  @Patch(':id') update(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBookDto) { return this.booksService.update(id, dto, req.user.id); }
  @Delete(':id') remove(@Request() req: any, @Param('id', ParseIntPipe) id: number) { return this.booksService.remove(id, req.user.id); }
}
