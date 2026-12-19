import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Insight } from './entities/insight.entity';
import { CreateInsightDto } from './dto/create-insight.dto';
import { UpdateInsightDto } from './dto/update-insight.dto';
import { BooksService } from '../books/books.service';
import { Session } from '../sessions/entities/session.entity';

@Injectable()
export class InsightsService {
  constructor(
    @InjectRepository(Insight) private readonly repository: Repository<Insight>,
    private readonly books: BooksService,
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
  ) {}

  async create(dto: CreateInsightDto, userId: number) {
    const book = await this.books.assertOwnership(dto.bookId, userId);
    if (dto.sessionId != null) {
      // A sessão precisa pertencer exatamente ao livro já verificado como do usuário.
      // Não distinguir sessão inexistente de sessão de outro livro/usuário.
      const session = await this.sessions.findOne({ where: { id: dto.sessionId, bookId: book.id } });
      if (!session) throw new NotFoundException('Sessão não encontrada para este livro.');
    }
    return this.repository.save(this.repository.create({
      bookId: book.id,
      isPublic: false,
      sessionId: dto.sessionId ?? null,
      page: dto.page ?? dto.pageNumber ?? null,
      content: dto.content || dto.quote || '',
    }));
  }

  async findByBook(bookId: number, userId: number) {
    await this.books.assertOwnership(bookId, userId);
    return this.repository.find({ where: { bookId }, order: { page: 'ASC' } });
  }

  async findOne(id: number, userId: number) {
    const item = await this.repository.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Insight não encontrado');
    await this.books.assertOwnership(item.bookId, userId);
    return item;
  }

  async update(id: number, dto: UpdateInsightDto, userId: number) {
    const item = await this.findOne(id, userId);
    if ('bookId' in dto || 'sessionId' in dto) {
      throw new BadRequestException('Os vínculos do insight são imutáveis.');
    }
    return this.repository.save(this.repository.merge(item, {
      isPublic: false,
      content: dto.content || dto.quote || item.content,
      page: dto.page ?? dto.pageNumber ?? item.page,
    }));
  }

  async setVisibility(id: number, userId: number, isPublic: boolean) {
    if (typeof isPublic !== 'boolean') throw new BadRequestException('Informe a visibilidade explicitamente.');
    const item = await this.findOne(id, userId);
    const result = await this.repository.update({ id: item.id, bookId: item.bookId }, { isPublic });
    if (!result.affected) throw new NotFoundException('Conteúdo não encontrado.');
    return { id: item.id, isPublic };
  }

  async remove(id: number, userId: number) {
    await this.repository.remove(await this.findOne(id, userId));
  }
}
