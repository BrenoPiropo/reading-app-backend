import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Insight } from './entities/insight.entity';
import { CreateInsightDto } from './dto/create-insight.dto';
import { UpdateInsightDto } from './dto/update-insight.dto';
import { BooksService } from '../books/books.service';
import { Session } from '../sessions/entities/session.entity';
import { Book } from '../books/entities/book.entity';
import { lockOwnedBook } from '../books/book-progress';
import { insightFields } from '../common/content-rules';

@Injectable()
export class InsightsService {
  constructor(
    @InjectRepository(Insight) private readonly repository: Repository<Insight>,
    private readonly books: BooksService,
  ) {}

  async create(dto: CreateInsightDto, userId: number) {
    return this.repository.manager.transaction('READ COMMITTED', async manager => {
      const book = await lockOwnedBook(manager, dto.bookId, userId);
      if (dto.sessionId != null) {
        const session = await manager.getRepository(Session).findOne({ where: { id: dto.sessionId, bookId: book.id } });
        if (!session) throw new NotFoundException('Sessão não encontrada para este livro.');
      }
      const fields = insightFields(dto, book.totalPages);
      const repo = manager.getRepository(Insight);
      return repo.save(repo.create({ ...fields, bookId: book.id, isPublic: false, sessionId: dto.sessionId ?? null }));
    });
  }

  async findByBook(bookId: number, userId: number) {
    await this.books.assertOwnership(bookId, userId);
    return this.repository.find({ where: { bookId }, order: { createdAt: 'DESC', id: 'DESC' } });
  }

  async findOne(id: number, userId: number) {
    const item = await this.repository.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Insight não encontrado.');
    await this.books.assertOwnership(item.bookId, userId);
    return item;
  }

  private async mutate<T>(id: number, userId: number, action: (manager: EntityManager, book: Book, item: Insight) => Promise<T>): Promise<T> {
    const original = await this.findOne(id, userId);
    return this.repository.manager.transaction('READ COMMITTED', async manager => {
      const book = await lockOwnedBook(manager, original.bookId, userId);
      const item = await manager.getRepository(Insight).findOne({ where: { id, bookId: book.id } });
      if (!item) throw new NotFoundException('Insight não encontrado.');
      return action(manager, book, item);
    });
  }

  async update(id: number, dto: UpdateInsightDto, userId: number) {
    if ('bookId' in dto || 'sessionId' in dto) throw new BadRequestException('Os vínculos do insight são imutáveis.');
    return this.mutate(id, userId, async (manager, book, item) => {
      const fields = insightFields(dto, book.totalPages, item);
      const repo = manager.getRepository(Insight);
      return repo.save(repo.merge(item, { ...fields, isPublic: false }));
    });
  }

  async setVisibility(id: number, userId: number, isPublic: boolean) {
    if (typeof isPublic !== 'boolean') throw new BadRequestException('Informe a visibilidade explicitamente.');
    return this.mutate(id, userId, async (manager, _book, item) => {
      const result = await manager.getRepository(Insight).update({ id: item.id, bookId: item.bookId }, { isPublic });
      if (!result.affected) throw new NotFoundException('Conteúdo não encontrado.');
      return { id: item.id, isPublic };
    });
  }

  async remove(id: number, userId: number) {
    await this.mutate(id, userId, async (manager, _book, item) => { await manager.getRepository(Insight).remove(item); });
  }
}
