import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { datedPage,pageLimit,decodeCursor,encodeCursor } from '../common/pagination';
import { Insight } from './entities/insight.entity';
import { CreateInsightDto } from './dto/create-insight.dto';
import { UpdateInsightDto } from './dto/update-insight.dto';
import { BooksService } from '../books/books.service';
import { Session } from '../sessions/entities/session.entity';
import { Book } from '../books/entities/book.entity';
import { lockOwnedBook } from '../books/book-progress';
import { isCivilDate,isPage } from '../books/reading-metrics';
import { insightFields } from '../common/content-rules';

@Injectable()
export class InsightsService {
  constructor(
    @InjectRepository(Insight) private readonly repository: Repository<Insight>,
    private readonly books: BooksService,
  ) {}

  async create(dto: CreateInsightDto, userId: number,key?:string) {
    if(key!==undefined&&!/^[A-Za-z0-9_-]{1,80}$/.test(key))throw new BadRequestException("Invalid Idempotency-Key");
    return this.repository.manager.transaction('READ COMMITTED', async manager => {
      const book = await lockOwnedBook(manager, dto.bookId, userId);
      const fields=insightFields(dto,book.totalPages),repo=manager.getRepository(Insight);
      const hash=createHash('sha256').update(JSON.stringify([book.id,fields.content,fields.page,dto.sessionId??null])).digest('hex');
      if(key){
        const [previous]=await manager.query('SELECT payload_hash,insight_id FROM insight_requests WHERE book_id=? AND request_key=?',[book.id,key]);
        if(previous){
          if(previous.payload_hash!==hash||previous.insight_id===null)throw new ConflictException('Idempotency-Key already used.');
          const item=await repo.findOne({where:{id:previous.insight_id,bookId:book.id}});
          if(!item)throw new ConflictException('Insight no longer exists.');
          return item;
        }
      }
      if (dto.sessionId != null) {
        const session = await manager.getRepository(Session).findOne({ where: { id: dto.sessionId, bookId: book.id } });
        if (!session) throw new NotFoundException('Sessão não encontrada para este livro.');
      }
      const item=await repo.save(repo.create({...fields,bookId:book.id,isPublic:false,sessionId:dto.sessionId??null}));
      if(key)await manager.query('INSERT INTO insight_requests(book_id,request_key,payload_hash,insight_id) VALUES (?,?,?,?)',[book.id,key,hash,item.id]);
      return item;
    });
  }

  async pageByBook(bookId:number,userId:number,rawLimit?:string,cursor?:string,date?:string,page?:string,session?:string,order?:string,search?:string){
    const book=await this.books.assertOwnedSummary(bookId,userId),limit=pageLimit(rawLimit);
    const q=this.repository.createQueryBuilder('i').leftJoinAndSelect('i.session','s').where('i.bookId=:bookId',{bookId});
    if(search!==undefined&&typeof search!=='string')throw new BadRequestException('Pesquisa inválida.');
    const term=search?.trim();if(term&&term.length>120)throw new BadRequestException('Pesquisa muito longa.');
    if(term)q.andWhere("i.content LIKE :term ESCAPE '!'",{term:'%'+term.replace(/[!%_]/g,c=>'!'+c)+'%'});
    if(date!==undefined){if(!isCivilDate(date))throw new BadRequestException('Invalid date');q.andWhere("COALESCE(s.readAt,DATE(i.created_at))=:day",{day:date});}
    if(page!==undefined){const n=Number(page);if(!/^\d+$/.test(page)||!isPage(n)||n>book.totalPages)throw new BadRequestException('Invalid page');q.andWhere('i.page=:page',{page:n});}
    if(session==='unlinked')q.andWhere('i.session_id IS NULL');
    else if(session!==undefined){const n=Number(session);if(!/^\d+$/.test(session)||!isPage(n))throw new BadRequestException('Invalid session');q.andWhere('i.session_id = :session',{session:n});}
    if(order===undefined||order==='recent')return datedPage(q,'i','createdAt',limit,cursor);
    if(order!=='page')throw new BadRequestException('Invalid order');
    const key='COALESCE(i.page,2147483648)',pos=decodeCursor(cursor,3);
    if(pos){
      if(typeof pos[0]!=='number'||!Number.isInteger(pos[0])||pos[0]<1||pos[0]>2147483648||typeof pos[1]!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{6}$/.test(pos[1])||!isPage(pos[2]))throw new BadRequestException('Invalid cursor');
      q.andWhere('('+key+'>:p OR ('+key+'=:p AND (i.created_at < :d OR (i.created_at = :d AND i.id < :id))))',{p:pos[0],d:pos[1],id:pos[2]});
    }
    const rows=await q.addSelect(key,'cursor_page').addSelect("DATE_FORMAT(i.createdAt,'%Y-%m-%d %H:%i:%s.%f')",'cursor_date').orderBy(key,'ASC').addOrderBy('i.createdAt','DESC').addOrderBy('i.id','DESC').limit(limit+1).getRawAndEntities();
    return {items:rows.entities.slice(0,limit),nextCursor:rows.entities.length>limit?encodeCursor([Number(rows.raw[limit-1].cursor_page),rows.raw[limit-1].cursor_date,rows.entities[limit-1].id]):null};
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
