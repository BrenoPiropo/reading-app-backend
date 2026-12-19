import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import { Insight } from '../insights/entities/insight.entity';
import { Book, BookStatus } from './entities/book.entity';
import { CreateBookDto } from './dto/create-book.dto';
import { isPage } from './reading-metrics';
import { lockOwnedBook, lastSession, deriveStatus } from './book-progress';
import { UpdateBookDto } from './dto/update-book.dto';
import { AddExternalBookDto } from './dto/add-external-book.dto';
import { normalizeBookText, normalizeIsbn, normalizeEditionKey, manualBookKey, isDuplicateKey } from './book-identity';

@Injectable()
export class BooksService {
  constructor(@InjectRepository(Book) private readonly bookRepository: Repository<Book>) {}

  async create(dto: CreateBookDto, userId: number): Promise<Book> {
    const page = dto.currentPage === undefined ? 0 : dto.currentPage;
    if (!isPage(dto.totalPages) || !isPage(page, 0) || page > dto.totalPages)
      throw new BadRequestException('Total de páginas ou progresso inválido.');
    const title = normalizeBookText(dto.title, 'Título');
    const author = normalizeBookText(dto.author, 'Autor');
    const isbn = normalizeIsbn(dto.isbn);
    const editionKey = normalizeEditionKey(dto.editionKey);
    const manualKey = isbn || editionKey ? null : manualBookKey(title, author, dto.totalPages);
    const book = this.bookRepository.create({ title, author, isbn, editionKey, manualKey, totalPages: dto.totalPages, coverUrl: dto.coverUrl, currentPage: page,
      status: deriveStatus(page, dto.totalPages, dto.status ?? BookStatus.TO_READ), userId });
    try {
      return await this.bookRepository.save(book);
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      const where: FindOptionsWhere<Book>[] = [];
      if (isbn) where.push({ userId, isbn });
      if (editionKey) where.push({ userId, editionKey });
      if (manualKey) where.push({ userId, manualKey });
      const matches = await this.bookRepository.find({ where });
      if (matches.length !== 1) throw new ConflictException('Identificadores de edição conflitantes.');
      // A retry never overwrites existing metadata/progress. Add only a missing alias.
      try {
        return await this.bookRepository.manager.transaction('READ COMMITTED', async manager => {
          const existing = await lockOwnedBook(manager, matches[0].id, userId);
          const same = (isbn && existing.isbn === isbn) || (editionKey && existing.editionKey === editionKey) || (manualKey && existing.manualKey === manualKey);
          if (!same || (isbn && existing.isbn && existing.isbn !== isbn) || (editionKey && existing.editionKey && existing.editionKey !== editionKey))
            throw new ConflictException('Identificadores de edição conflitantes.');
          if ((isbn && !existing.isbn) || (editionKey && !existing.editionKey)) {
            existing.isbn = existing.isbn ?? isbn;
            existing.editionKey = existing.editionKey ?? editionKey;
            return manager.getRepository(Book).save(existing);
          }
          return existing;
        });
      } catch (conflict) {
        if (isDuplicateKey(conflict)) throw new ConflictException('Identificadores de edição conflitantes.');
        throw conflict;
      }
    }
  }

  async upsertAndAddToShelf(dto: AddExternalBookDto, userId: number): Promise<Book> {
    const { externalId, ...fields } = dto;
    const editionKey = normalizeEditionKey(externalId);
    if (!editionKey || (fields.editionKey != null && normalizeEditionKey(fields.editionKey) !== editionKey))
      throw new BadRequestException('Identificador de edição inválido ou conflitante.');
    return this.create({ ...fields, editionKey }, userId);
  }

  findAll(userId: number): Promise<Book[]> {
    return this.bookRepository.find({ where: { userId }, relations: ['sessions'], order: { id: 'DESC', sessions: { readAt: 'DESC', id: 'DESC' } } });
  }

  async findOne(id: number, userId: number): Promise<Book> {
    const book = await this.bookRepository.findOne({ where: { id, userId }, relations: ['sessions', 'insights', 'review'], order: { sessions: { readAt: 'DESC', id: 'DESC' }, insights: { createdAt: 'DESC', id: 'DESC' } } });
    if (!book) throw new NotFoundException('Livro não encontrado.');
    return book;
  }

  async assertOwnership(id: number, userId: number): Promise<Book> { return this.findOne(id, userId); }

  async update(id: number, dto: UpdateBookDto, userId: number): Promise<Book> {
    try {
      return await this.bookRepository.manager.transaction('READ COMMITTED', async manager => {
        const book = await lockOwnedBook(manager, id, userId);
        const last = await lastSession(manager, id);
        if ((dto.totalPages !== undefined && !isPage(dto.totalPages)) || (dto.currentPage !== undefined && !isPage(dto.currentPage, 0)))
          throw new BadRequestException('Total de páginas ou progresso inválido.');
        const page = last?.endPage ?? dto.currentPage ?? book.currentPage;
        const total = dto.totalPages ?? book.totalPages;
        if (total < book.totalPages) {
          const lastNote = await manager.getRepository(Insight).findOne({ where: { bookId: id }, order: { page: 'DESC' } });
          if (lastNote?.page > total) throw new BadRequestException('O total não pode ser inferior à página de uma anotação existente.');
        }
        if (last && dto.currentPage !== undefined && dto.currentPage !== page)
          throw new BadRequestException('Progress is derived from reading sessions.');
        if (!isPage(total) || !isPage(page, 0) || page > total) throw new BadRequestException('Total de páginas não pode ser inferior ao progresso.');
        const title = dto.title === undefined ? book.title : normalizeBookText(dto.title, 'Título');
        const author = dto.author === undefined ? book.author : normalizeBookText(dto.author, 'Autor');
        const isbn = dto.isbn === undefined ? book.isbn ?? null : normalizeIsbn(dto.isbn);
        const editionKey = dto.editionKey === undefined ? book.editionKey ?? null : normalizeEditionKey(dto.editionKey);
        // Allow legacy duplicates to retain their metadata if identity-defining fields did not change.
        const unchangedManual = !isbn && !editionKey && !book.isbn && !book.editionKey &&
          manualBookKey(title,author,total) === manualBookKey(book.title,book.author,book.totalPages);
        const manualKey = isbn || editionKey ? null : unchangedManual ? book.manualKey ?? null : manualBookKey(title,author,total);
        const repo = manager.getRepository(Book);
        return repo.save(repo.merge(book, { title, author, isbn, editionKey, manualKey, totalPages: total, ...(dto.coverUrl !== undefined ? {coverUrl: dto.coverUrl} : {}), currentPage: page,
          status: deriveStatus(page, total, dto.status ?? book.status) }));
      });
    } catch (error) {
      if (isDuplicateKey(error)) throw new ConflictException('Esta edição já está cadastrada na sua estante.');
      throw error;
    }
  }

  async remove(id: number, userId: number): Promise<void> {
    await this.bookRepository.manager.transaction('READ COMMITTED', async manager => {
      const book = await lockOwnedBook(manager, id, userId);
      await manager.getRepository(Book).remove(book);
    });
  }
}
