import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Session } from './entities/session.entity';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
import { BooksService } from '../books/books.service';

@Injectable()
export class SessionsService {
  constructor(@InjectRepository(Session) private readonly sessionRepository: Repository<Session>, private readonly booksService: BooksService) {}

  async create(dto: CreateSessionDto, userId: number): Promise<Session> {
    const book = await this.booksService.assertOwnership(dto.bookId, userId);
    if (dto.endPage < dto.startPage) throw new BadRequestException('A página final não pode ser menor que a inicial.');
    if (dto.endPage > book.totalPages) throw new BadRequestException('A página final excede o total do livro.');
    const readAt = (dto.readAt || new Date().toISOString()).split('T')[0] as any;
    const saved = await this.sessionRepository.save(this.sessionRepository.create({ ...dto, readAt }));
    if (dto.endPage > (book.currentPage || 0)) await this.booksService.update(book.id, { currentPage: dto.endPage }, userId);
    return saved;
  }

  async findAllByBook(bookId: number, userId: number): Promise<Session[]> {
    await this.booksService.assertOwnership(bookId, userId);
    return this.sessionRepository.find({ where: { bookId }, order: { readAt: 'DESC' } });
  }

  async findOne(id: number, userId: number): Promise<Session> {
    const session = await this.sessionRepository.findOne({ where: { id } });
    if (!session) throw new NotFoundException(`Sessão com ID ${id} não encontrada`);
    await this.booksService.assertOwnership(session.bookId, userId);
    return session;
  }

  async update(id: number, dto: UpdateSessionDto, userId: number): Promise<Session> {
    const session = await this.findOne(id, userId);
    if ('bookId' in dto) throw new BadRequestException('O livro da sessão é imutável.');
    const start = dto.startPage ?? session.startPage; const end = dto.endPage ?? session.endPage;
    if (end < start) throw new BadRequestException('A página final não pode ser menor que a inicial.');
    const book = await this.booksService.assertOwnership(session.bookId, userId);
    if (end > book.totalPages) throw new BadRequestException('A página final excede o total do livro.');
    const readAt = dto.readAt ? dto.readAt.split('T')[0] as any : session.readAt;
    const saved = await this.sessionRepository.save(this.sessionRepository.merge(session, {
      startPage: start,
      endPage: end,
      ...(dto.durationMinutes !== undefined ? { durationMinutes: dto.durationMinutes } : {}),
      readAt,
    }));
    if (end > (book.currentPage || 0)) await this.booksService.update(book.id, { currentPage: end }, userId);
    return saved;
  }

  async remove(id: number, userId: number): Promise<void> { await this.sessionRepository.remove(await this.findOne(id, userId)); }
}
