import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, LessThan, In } from 'typeorm';
import { Session } from '../sessions/entities/session.entity';
import { idCursor,pageLimit,pageOf,encodeCursor } from '../common/pagination';
import { readingMetrics } from './reading-metrics';
import { publicBook } from './book-response';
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

  async shelfStats(userId:number){
    // Narrow projections, no cartesian relation joins and no note contents.
    const books=await this.bookRepository.find({where:{userId},select:{id:true,status:true,totalPages:true,currentPage:true}});
    const ranges:{bookId:number;startPage:number;endPage:number}[]=await this.bookRepository.manager.query('SELECT s.book_id bookId,s.start_page startPage,s.end_page endPage FROM reading_sessions s JOIN books b ON b.id=s.book_id WHERE b.users_Id=?',[userId]);
    const groups=new Map<number,typeof ranges>();
    for(const range of ranges){const group=groups.get(range.bookId)||[];group.push(range);groups.set(range.bookId,group);}
    return books.reduce((sum,b)=>{const m=readingMetrics(b.totalPages,b.currentPage,groups.get(b.id));return {books:sum.books+1,reading:sum.reading+Number(b.status===BookStatus.READING),pagesRead:sum.pagesRead+m.pagesRead,uniquePagesRead:sum.uniquePagesRead+m.uniquePagesRead};},{books:0,reading:0,pagesRead:0,uniquePagesRead:0});
  }

  async shelfPage(userId:number,rawLimit?:string,rawCursor?:string,search?:string,status?:string){
    const limit=pageLimit(rawLimit),cursor=idCursor(rawCursor);
    if(search!==undefined&&typeof search!=='string')throw new BadRequestException('Pesquisa inválida.');
    const term=search?.trim();
    if(term && term.length>120)throw new BadRequestException('Pesquisa muito longa.');
    if(status!==undefined&&!Object.values(BookStatus).includes(status as BookStatus))throw new BadRequestException('Status inválido.');
    let books:Book[];
    if(term||status){
      const q=this.bookRepository.createQueryBuilder('b').where('b.userId = :userId',{userId});
      if(cursor)q.andWhere('b.id < :cursor',{cursor});
      if(status)q.andWhere('b.status = :status',{status});
      if(term)q.andWhere("(b.title LIKE :term ESCAPE '!' OR b.author LIKE :term ESCAPE '!')",{term:'%'+term.replace(/[!%_]/g,c=>'!'+c)+'%'});
      books=await q.orderBy('b.id','DESC').take(limit+1).getMany();
    }else books=await this.bookRepository.find({where:{userId,...(cursor?{id:LessThan(cursor)}:{})},order:{id:'DESC'},take:limit+1});
    const page=pageOf(books,limit,b=>encodeCursor([b.id]));
    const ranges=page.items.length?await this.bookRepository.manager.getRepository(Session).find({where:{bookId:In(page.items.map(b=>b.id))},select:{bookId:true,startPage:true,endPage:true}}):[];
    const byBook=new Map<number,Session[]>();for(const r of ranges){const group=byBook.get(r.bookId)||[];group.push(r);byBook.set(r.bookId,group);}
    return {...page,items:page.items.map(b=>({...publicBook(b),readingMetrics:readingMetrics(b.totalPages,b.currentPage,byBook.get(b.id))}))};
  }
  async bookSummary(id:number,userId:number){
    const book=await this.assertOwnedSummary(id,userId);
    const manager=this.bookRepository.manager;
    const [ranges,noteCount,review]=await Promise.all([
      manager.getRepository(Session).find({where:{bookId:id},select:{startPage:true,endPage:true}}),
      manager.getRepository(Insight).count({where:{bookId:id}}),
      manager.getRepository(Book).findOne({where:{id,userId},relations:['review']})
    ]);
    book.review=review?.review ?? null;
    return {...publicBook(book),readingMetrics:readingMetrics(book.totalPages,book.currentPage,ranges),sessionCount:ranges.length,insightCount:noteCount};
  }
  async assertOwnedSummary(id:number,userId:number):Promise<Book>{
    const book=await this.bookRepository.findOne({where:{id,userId}});
    if(!book)throw new NotFoundException('Livro nao encontrado.');
    return book;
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
          if (lastNote?.page != null && lastNote.page > total) throw new BadRequestException('O total não pode ser inferior à página de uma anotação existente.');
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
