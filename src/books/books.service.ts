import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Book, BookStatus } from './entities/book.entity';
import { CreateBookDto } from './dto/create-book.dto';
import { isPage } from './reading-metrics';
import { lockOwnedBook, lastSession, deriveStatus } from './book-progress';
import { UpdateBookDto } from './dto/update-book.dto';
import { AddExternalBookDto } from './dto/add-external-book.dto';

@Injectable()
export class BooksService {
  constructor(@InjectRepository(Book) private readonly bookRepository: Repository<Book>) {}

  async create(dto: CreateBookDto, userId: number): Promise<Book> {
    const page = dto.currentPage === undefined ? 0 : dto.currentPage;
    if (!isPage(dto.totalPages) || !isPage(page, 0) || page > dto.totalPages)
      throw new BadRequestException('Total de páginas ou progresso inválido.');
    return this.bookRepository.save(this.bookRepository.create({ ...dto, currentPage: page,
      status: deriveStatus(page, dto.totalPages, dto.status ?? BookStatus.TO_READ), userId }));
  }

  async upsertAndAddToShelf(dto: AddExternalBookDto, userId: number): Promise<Book> {
    if (!isPage(dto.totalPages)) throw new BadRequestException('Informe um total de páginas positivo.');
    const existing = await this.bookRepository.findOne({ where: { title: dto.title, userId } });
    if (existing) return existing;
    return this.bookRepository.save(this.bookRepository.create({
      title: dto.title, author: dto.author, totalPages: dto.totalPages,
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
    return this.bookRepository.manager.transaction('READ COMMITTED', async manager => {
      const book = await lockOwnedBook(manager, id, userId);
      const last = await lastSession(manager, id);
      if (dto.totalPages !== undefined && !isPage(dto.totalPages) || dto.currentPage !== undefined && !isPage(dto.currentPage, 0))
        throw new BadRequestException('Total de páginas ou progresso inválido.');
      const page = last?.endPage ?? dto.currentPage ?? book.currentPage;
      const total = dto.totalPages ?? book.totalPages;
      if (last && dto.currentPage !== undefined && dto.currentPage !== page)
        throw new BadRequestException('Progress is derived from reading sessions.');
      if (!isPage(total) || !isPage(page, 0) || page > total) throw new BadRequestException('Total pages cannot be below progress.');
      const repo = manager.getRepository(Book);
      return repo.save(repo.merge(book, { ...dto, currentPage: page, status: deriveStatus(page, total, dto.status ?? book.status) }));
    });
  }

  async remove(id: number, userId: number): Promise<void> {
    await this.bookRepository.remove(await this.findOne(id, userId));
  }
}
