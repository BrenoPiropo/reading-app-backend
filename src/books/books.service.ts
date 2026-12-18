import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Book, BookStatus } from './entities/book.entity';
import { CreateBookDto } from './dto/create-book.dto';
import { UpdateBookDto } from './dto/update-book.dto';
import { AddExternalBookDto } from './dto/add-external-book.dto';

@Injectable()
export class BooksService {
  constructor(@InjectRepository(Book) private readonly bookRepository: Repository<Book>) {}

  async create(dto: CreateBookDto, userId: number): Promise<Book> {
    return this.bookRepository.save(this.bookRepository.create({ ...dto, userId }));
  }

  async upsertAndAddToShelf(dto: AddExternalBookDto, userId: number): Promise<Book> {
    const existing = await this.bookRepository.findOne({ where: { title: dto.title, userId } });
    if (existing) return existing;
    return this.bookRepository.save(this.bookRepository.create({
      title: dto.title, author: dto.author, totalPages: dto.totalPages || 0,
      currentPage: 0, coverUrl: dto.coverUrl || null, status: BookStatus.TO_READ, userId,
    }));
  }

  findAll(userId: number): Promise<Book[]> {
    return this.bookRepository.find({ where: { userId }, relations: ['sessions'] });
  }

  async findOne(id: number, userId: number): Promise<Book> {
    const book = await this.bookRepository.findOne({ where: { id, userId }, relations: ['sessions', 'insights', 'review'] });
    if (!book) throw new NotFoundException(`Livro com ID ${id} não encontrado`);
    return book;
  }

  async assertOwnership(id: number, userId: number): Promise<Book> { return this.findOne(id, userId); }

  async update(id: number, dto: UpdateBookDto, userId: number): Promise<Book> {
    const book = await this.findOne(id, userId);
    if (dto.currentPage !== undefined && dto.currentPage >= book.totalPages) dto.status = BookStatus.FINISHED;
    return this.bookRepository.save(this.bookRepository.merge(book, dto));
  }

  async remove(id: number, userId: number): Promise<void> {
    await this.bookRepository.remove(await this.findOne(id, userId));
  }
}
