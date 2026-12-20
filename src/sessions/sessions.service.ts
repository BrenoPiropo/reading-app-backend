import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { createHash } from 'crypto';
import { datedPage,pageLimit } from '../common/pagination';
import { Session } from './entities/session.entity';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
import { BooksService } from '../books/books.service';
import { Book } from '../books/entities/book.entity';
import { isCivilDate, isPage } from '../books/reading-metrics';
import { lockOwnedBook, recalculateProgress } from '../books/book-progress';

@Injectable()
export class SessionsService {
  constructor(@InjectRepository(Session) private readonly sessionRepository: Repository<Session>, private readonly booksService: BooksService) {}

  private validatePages(start: number, end: number, book: Book) {
    if (!isPage(start) || !isPage(end) || end < start)
      throw new BadRequestException('Invalid page range.');
    if (end > book.totalPages) throw new BadRequestException('End page exceeds total pages.');
  }

  async create(dto: CreateSessionDto, userId: number, key?: string): Promise<Session> {
    if (key !== undefined && !/^[A-Za-z0-9_-]{1,80}$/.test(key))
      throw new BadRequestException('Invalid Idempotency-Key.');
    if (!isCivilDate(dto.readAt)) throw new BadRequestException('Data de leitura inválida: use AAAA-MM-DD.');
    if (dto.durationMinutes != null && !isPage(dto.durationMinutes, 0)) throw new BadRequestException('Duração inválida.');
    const readAt = dto.readAt;
    const hash = createHash('sha256').update(JSON.stringify([dto.bookId, dto.startPage, dto.endPage, dto.durationMinutes ?? null, readAt])).digest('hex');
    return this.sessionRepository.manager.transaction('READ COMMITTED', async manager => {
      const book = await lockOwnedBook(manager, dto.bookId, userId);
      const repo = manager.getRepository(Session);
      if (key) {
        const [previous] = await manager.query(
          'SELECT payload_hash, session_id FROM session_requests WHERE book_id = ? AND request_key = ?', [book.id, key]);
        if (previous) {
          if (previous.payload_hash !== hash || previous.session_id === null)
            throw new ConflictException('Idempotency-Key already used.');
          const session = await repo.findOne({ where: { id: previous.session_id, bookId: book.id } });
          if (!session) throw new ConflictException('Session no longer exists.');
          return session;
        }
      }
      this.validatePages(dto.startPage, dto.endPage, book);
      const saved = await repo.save(repo.create({ bookId: book.id, startPage: dto.startPage, endPage: dto.endPage, durationMinutes: dto.durationMinutes, readAt }));
      await recalculateProgress(manager, book);
      if (key) await manager.query(
        'INSERT INTO session_requests (book_id, request_key, payload_hash, session_id) VALUES (?, ?, ?, ?)',
        [book.id, key, hash, saved.id]);
      return saved;
    });
  }

  async pageByBook(bookId:number,userId:number,limit?:string,cursor?:string,date?:string,page?:string){
    const book=await this.booksService.assertOwnedSummary(bookId,userId);
    const q=this.sessionRepository.createQueryBuilder('s').where('s.bookId=:bookId',{bookId});
    if(date!==undefined){if(!isCivilDate(date))throw new BadRequestException('Invalid date');q.andWhere('s.readAt=:dateFilter',{dateFilter:date});}
    if(page!==undefined){const n=Number(page);if(!/^\d+$/.test(page)||!isPage(n)||n>book.totalPages)throw new BadRequestException('Invalid page');q.andWhere('s.start_page <= :page AND s.end_page >= :page',{page:n});}
    return datedPage(q,'s','readAt',pageLimit(limit),cursor,false,true);
  }
  async findAllByBook(bookId: number, userId: number): Promise<Session[]> {
    await this.booksService.assertOwnership(bookId, userId);
    return this.sessionRepository.find({ where: { bookId }, order: { readAt: 'DESC', id: 'DESC' } });
  }

  async findOne(id: number, userId: number): Promise<Session> {
    const session = await this.sessionRepository.findOne({ where: { id } });
    if (!session) throw new NotFoundException('Session not found.');
    await this.booksService.assertOwnership(session.bookId, userId);
    return session;
  }

  async streak(userId: number): Promise<{ readDates: string[] }> {
    const rows = await this.sessionRepository.manager.query(
      "SELECT DISTINCT DATE_FORMAT(s.readAt, '%Y-%m-%d') AS readDate FROM reading_sessions s INNER JOIN books b ON b.id = s.book_id WHERE b.users_Id = ? ORDER BY readDate", [userId]);
    return { readDates: rows.map((row:{readDate:string}) => row.readDate) };
  }

  private async mutate<T>(id: number, userId: number, action: (manager: EntityManager, book: Book, session: Session) => Promise<T>): Promise<T> {
    const original = await this.findOne(id, userId);
    return this.sessionRepository.manager.transaction('READ COMMITTED', async manager => {
      const book = await lockOwnedBook(manager, original.bookId, userId);
      const session = await manager.getRepository(Session).findOne({ where: { id, bookId: book.id } });
      if (!session) throw new NotFoundException('Session not found.');
      const result = await action(manager, book, session);
      await recalculateProgress(manager, book);
      return result;
    });
  }

  async update(id: number, dto: UpdateSessionDto, userId: number): Promise<Session> {
    if ('bookId' in dto) throw new BadRequestException('Session book is immutable.');
    return this.mutate(id, userId, async (manager, book, session) => {
      if (dto.readAt !== undefined && !isCivilDate(dto.readAt)) throw new BadRequestException('Data de leitura inválida: use AAAA-MM-DD.');
      if (dto.durationMinutes != null && !isPage(dto.durationMinutes, 0)) throw new BadRequestException('Duração inválida.');
      const start = dto.startPage === undefined ? Math.max(1, session.startPage) : dto.startPage;
      const end = dto.endPage === undefined ? session.endPage : dto.endPage;
      this.validatePages(start, end, book);
      const repo = manager.getRepository(Session);
      await repo.update({ id: session.id, bookId: book.id }, {
        startPage: start, endPage: end,
        ...(dto.durationMinutes !== undefined ? { durationMinutes: dto.durationMinutes } : {}),
        readAt: dto.readAt === undefined ? session.readAt : dto.readAt,
      });
      return repo.findOneByOrFail({id:session.id,bookId:book.id});
    });
  }

  async remove(id: number, userId: number): Promise<void> {
    await this.mutate(id, userId, async (manager, _book, session) => {
      await manager.getRepository(Session).remove(session);
    });
  }
}
