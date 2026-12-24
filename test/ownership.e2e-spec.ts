import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as request from 'supertest';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { AccountSessions } from '../src/auth/account-sessions';
import { JwtStrategy } from '../src/auth/jwt.strategy';
import { Book, BookStatus } from '../src/books/entities/book.entity';
import { BooksService } from '../src/books/books.service';
import { Insight } from '../src/insights/entities/insight.entity';
import { InsightsController } from '../src/insights/insights.controller';
import { InsightsService } from '../src/insights/insights.service';
import { Review } from '../src/reviews/entities/review.entity';
import { ReviewsController } from '../src/reviews/reviews.controller';
import { ReviewsService } from '../src/reviews/reviews.service';
import { Session } from '../src/sessions/entities/session.entity';
import { SessionsController } from '../src/sessions/sessions.controller';
import { SessionsService } from '../src/sessions/sessions.service';
import { User } from '../src/users/entities/user.entity';

// Mirrors only the repository operations exercised here; no production DB is used.
function memoryRepository<T extends { id: number }>(rows: T[]) {
  const matches = (row: T, where: Partial<T>) => Object.entries(where).every(([k, v]) => row[k as keyof T] === v);
  return {
    findOne: async ({ where, order }: { where: Partial<T>; order?: any }) => {
      const found = rows.filter(row => matches(row, where));
      if (order?.endPage === "DESC") found.sort((a: any, b: any) => b.endPage - a.endPage);
      return found[0] ?? null;
    },
    find: async ({ where }: { where: Partial<T> }) => rows.filter(row => matches(row, where)),
    update: async (where: Partial<T>, fields: Partial<T>) => {
      const found=rows.filter(row=>matches(row,where));
      for(const row of found)Object.assign(row,fields);
      return {affected:found.length};
    },
    findOneByOrFail: async (where: Partial<T>) => {
      const found=rows.find(row=>matches(row,where));
      if(!found)throw new Error('Entity not found');
      return found;
    },
    create: (fields: Partial<T>) => ({ ...fields }),
    merge: (entity: T, fields: Partial<T>) => Object.assign(entity, fields),
    save: async (entity: T) => {
      if (!entity.id) entity.id = Math.max(0, ...rows.map(row => row.id)) + 1;
      const index = rows.findIndex(row => row.id === entity.id);
      if (index === -1) rows.push(entity);
      else rows[index] = entity;
      return entity;
    },
    remove: async (entity: T) => {
      const index = rows.findIndex(row => row.id === entity.id);
      if (index !== -1) rows.splice(index, 1);
      return entity;
    },
  };
}

describe('FS-03 ownership authorization (HTTP, real JWT, in-memory repositories)', () => {
  const secret = 'fs03-test-only-not-for-production-123456';
  const users = [
    { id: 1, name: 'Reader A', email: 'a@example.test' },
    { id: 2, name: 'Reader B', email: 'b@example.test' },
  ] as User[];
  const books: Book[] = [];
  const sessions: Session[] = [];
  const reviews: Review[] = [];
  const insights: Insight[] = [];
  let app: INestApplication;
  let tokens: string[];
  const bookA = 101;
  const otherBookA = 102;
  const bookB = 201;
  const sessionA = 11;
  const otherSessionA = 12;
  const sessionB = 21;
  const reviewA = 31;
  const reviewB = 41;
  const insightA = 51;
  const insightB = 61;
  const date = '2026-12-19';
  const snapshot = () => JSON.parse(JSON.stringify({ books, sessions, reviews, insights }));
  const makeBook = (id: number, userId: number) => ({ id, userId, totalPages: 200, currentPage: 20, status: BookStatus.READING }) as Book;
  const makeSession = (id: number, bookId: number) => ({ id, bookId, startPage: 1, endPage: 20, durationMinutes: 10, readAt: date }) as unknown as Session;

  beforeAll(async () => {
    const bookRepo = memoryRepository(books);
    const sessionRepo = memoryRepository(sessions);
    const reviewRepo = memoryRepository(reviews);
    const insightRepo = memoryRepository(insights);
    const manager = { getRepository: (entity: any) => entity === Book ? bookRepo : entity === Session ? sessionRepo : entity === Review ? reviewRepo : insightRepo, transaction: async (_isolation: string, action: any) => action(manager) };
    Object.assign(reviewRepo, { manager });
    Object.assign(insightRepo, { manager });
    Object.assign(bookRepo, { manager });
    Object.assign(sessionRepo, { manager });
    const module = await Test.createTestingModule({
      imports: [PassportModule.register({ defaultStrategy: 'jwt' }), JwtModule.register({ secret, signOptions: { expiresIn: '1h' } })],
      controllers: [SessionsController, ReviewsController, InsightsController],
      providers: [
        JwtStrategy, {provide:AccountSessions,useValue:{active:async()=>true}}, BooksService, SessionsService, ReviewsService, InsightsService,
        { provide: ConfigService, useValue: new ConfigService({ JWT_SECRET: secret }) },
        { provide: getRepositoryToken(User), useValue: memoryRepository(users) },
        { provide: getRepositoryToken(Book), useValue: bookRepo },
        { provide: getRepositoryToken(Session), useValue: sessionRepo },
        { provide: getRepositoryToken(Review), useValue: reviewRepo },
        { provide: getRepositoryToken(Insight), useValue: insightRepo },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    }).compile();
    const jwt = module.get(JwtService);
    tokens = users.map(user => jwt.sign({ sub: user.id, email: user.email, version: 0 }));
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  beforeEach(() => {
    books.splice(0, books.length, makeBook(bookA, 1), makeBook(otherBookA, 1), makeBook(bookB, 2));
    sessions.splice(0, sessions.length, makeSession(sessionA, bookA), makeSession(otherSessionA, otherBookA), makeSession(sessionB, bookB));
    reviews.splice(0, reviews.length, { id: reviewA, bookId: bookA, rating: 4, content: 'Review A text' } as Review, { id: reviewB, bookId: bookB, rating: 4, content: 'Review B text' } as Review);
    insights.splice(0, insights.length, { id: insightA, bookId: bookA, sessionId: sessionA, page: 10, content: 'Insight A' } as Insight, { id: insightB, bookId: bookB, sessionId: sessionB, page: 10, content: 'Insight B' } as Insight);
  });

  afterAll(async () => { await app?.close(); });

  const api = () => request(app.getHttpServer());
  const bearer = (account = 0) => 'Bearer ' + tokens[account];

  it.each([bookB, otherBookA, bookA, null])('rejects session book reassignment (%s) without modifying data', async target => {
    const before = snapshot();
    await api().patch('/api/sessions/' + sessionA).set('Authorization', bearer()).send({ bookId: target, endPage: 30 }).expect(400);
    expect(snapshot()).toEqual(before);
  });

  it.each([bookB, otherBookA, bookA, null])('rejects review book reassignment (%s) without modifying data', async target => {
    const before = snapshot();
    await api().patch('/api/reviews/' + reviewA).set('Authorization', bearer()).send({ bookId: target, rating: 5 }).expect(400);
    expect(snapshot()).toEqual(before);
  });

  it.each([sessionB, otherSessionA, 99999])('rejects insight with unrelated or missing session (%s) without writing', async target => {
    const before = snapshot();
    await api().post('/api/insights').set('Authorization', bearer()).send({ bookId: bookA, sessionId: target, content: 'Invalid association' }).expect(404);
    expect(snapshot()).toEqual(before);
  });

  it.each([{ bookId: bookB }, { sessionId: sessionB }, { sessionId: null }])('rejects insight relationship patch (%j)', async fields => {
    const before = snapshot();
    await api().patch('/api/insights/' + insightA).set('Authorization', bearer()).send({ ...fields, content: 'Changed' }).expect(400);
    expect(snapshot()).toEqual(before);
  });

  it('rejects relationship changes even when services are called without HTTP validation', async () => {
    const before = snapshot();
    const sessionPatch = { bookId: bookB, endPage: 30 };
    const reviewPatch = { bookId: bookB, rating: 5 };
    const insightPatch = { sessionId: sessionB, content: 'Changed' };
    await expect(app.get(SessionsService).update(sessionA, sessionPatch, 1)).rejects.toMatchObject({ status: 400 });
    await expect(app.get(ReviewsService).update(reviewA, reviewPatch, 1)).rejects.toMatchObject({ status: 400 });
    await expect(app.get(InsightsService).update(insightA, insightPatch, 1)).rejects.toMatchObject({ status: 400 });
    expect(snapshot()).toEqual(before);
  });

  it('permits session and review updates without changing book ownership', async () => {
    const session = await api().patch('/api/sessions/' + sessionA).set('Authorization', bearer()).send({ endPage: 30, durationMinutes: 15 }).expect(200);
    expect(session.body).toMatchObject({ id: sessionA, bookId: bookA, endPage: 30, durationMinutes: 15 });
    expect(books.find(book => book.id === bookA)?.currentPage).toBe(30);
    expect(books.find(book => book.id === bookB)?.currentPage).toBe(20);
    const review = await api().patch('/api/reviews/' + reviewA).set('Authorization', bearer()).send({ rating: 5, content: 'Edited review' }).expect(200);
    expect(review.body).toMatchObject({ id: reviewA, bookId: bookA, rating: 5, content: 'Edited review' });
    expect(reviews.find(row => row.id === reviewB)?.rating).toBe(4);
  });

  it('permits creating insight for its own session, without session, and editing its content', async () => {
    const linked = await api().post('/api/insights').set('Authorization', bearer()).send({ bookId: bookA, sessionId: sessionA, content: 'Linked', page: 15 }).expect(201);
    expect(linked.body).toMatchObject({ bookId: bookA, sessionId: sessionA, content: 'Linked' });
    const unlinked = await api().post('/api/insights').set('Authorization', bearer()).send({ bookId: bookA, content: 'Unlinked' }).expect(201);
    expect(unlinked.body.bookId).toBe(bookA);
    expect(unlinked.body.sessionId == null).toBe(true);
    const edited = await api().patch('/api/insights/' + insightA).set('Authorization', bearer()).send({ content: 'Edited', page: 12 }).expect(200);
    expect(edited.body).toMatchObject({ bookId: bookA, sessionId: sessionA, page: 12, content: 'Edited' });
  });

  it('denies the other account reading, updating and deleting protected resources', async () => {
    const before = snapshot();
    for (const [kind, id, patch] of [
      ['sessions', sessionA, { endPage: 30 }],
      ['reviews', reviewA, { rating: 5 }],
      ['insights', insightA, { content: 'Cross-account' }],
    ] as const) {
      await api().get('/api/' + kind + '/book/' + bookA).set('Authorization', bearer(1)).expect(404);
      await api().patch('/api/' + kind + '/' + id).set('Authorization', bearer(1)).send(patch).expect(404);
      await api().delete('/api/' + kind + '/' + id).set('Authorization', bearer(1)).expect(404);
    }
    expect(snapshot()).toEqual(before);
  });

  it('rejects creation using another account book and unauthenticated modification', async () => {
    const before = snapshot();
    await api().post('/api/sessions').set('Authorization', bearer()).send({ bookId: bookB, startPage: 1, endPage: 2, readAt: date }).expect(404);
    await api().post('/api/reviews').set('Authorization', bearer()).send({ bookId: bookB, rating: 5, content: 'Forbidden review text' }).expect(404);
    await api().post('/api/insights').set('Authorization', bearer()).send({ bookId: bookB, sessionId: sessionB, content: 'Denied' }).expect(404);
    await api().patch('/api/sessions/' + sessionA).send({ endPage: 30 }).expect(401);
    expect(snapshot()).toEqual(before);
  });
});

