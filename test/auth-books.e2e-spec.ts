import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as request from 'supertest';
import { AuthController } from '../src/auth/auth.controller';
import { AccountSessions } from '../src/auth/account-sessions';
import { AuthService } from '../src/auth/auth.service';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../src/auth/jwt.strategy';
import { BooksController } from '../src/books/books.controller';
import { BooksService } from '../src/books/books.service';
import { Book } from '../src/books/entities/book.entity';
import { User } from '../src/users/entities/user.entity';

describe('FS-02 authentication contract (real JWT, in-memory repositories)', () => {
  let app: INestApplication;
  const users: User[] = [];
  const books: Book[] = [];
  const secret = 'fs02-test-only-not-for-production-123456';
  const password = 'TestPassword123!';
  const payload = { title: 'FS02 test book', author: 'Test author', totalPages: 120, status: 'to_read' };
  let tokenA: string;
  let tokenB: string;
  let userA: number;
  let bookId: number;

  beforeAll(async () => {
    const userRepo = {
      findOne: async ({ where }: { where: Partial<User> }) => {
        const user = users.find(u => Object.entries(where).every(([k, v]) => u[k as keyof User] === v));
        if (!user) return null;
        const safe: Partial<User> = {...user};
        delete safe.password;
        return safe;
      },
      create: (u: User) => u,
      save: async (u: User) => { const saved = { ...u, id: users.length + 1 }; users.push(saved); return saved; },
      createQueryBuilder: () => ({
        addSelect() { return this; },
        where(_query: string, params: { email: string }) {
          return { getOne: async () => users.find(u => u.email === params.email) };
        },
      }),
    };
    const bookRepo = {
      create: (b: Book) => b,
      save: async (b: Book) => { const saved = { ...b, id: books.length + 1, sessions: [] as Book["sessions"] }; books.push(saved); return saved; },
      find: async ({ where }: { where: Partial<Book> }) => books.filter(b => b.userId === where.userId),
      findOne: async ({ where }: { where: Partial<Book> }) => books.find(b => b.id === where.id && b.userId === where.userId),
    };
    const mod = await Test.createTestingModule({
      imports: [PassportModule.register({ defaultStrategy: 'jwt' }), JwtModule.register({ secret, signOptions: { expiresIn: '1h' } })],
      controllers: [AuthController, BooksController],
      providers: [
        AuthService, BooksService, JwtStrategy,
        {provide:AccountSessions,useFactory:(jwt:JwtService)=>({issue:async(u:User)=>({user:{id:u.id,name:u.name,email:u.email},access_token:jwt.sign({sub:u.id,email:u.email,version:u.authVersion??0}),refresh_token:"test-refresh"}),active:async()=>true}),inject:[JwtService]},
        { provide: ConfigService, useValue: new ConfigService({ JWT_SECRET: secret }) },
        { provide: getRepositoryToken(User), useValue: userRepo },
        { provide: getRepositoryToken(Book), useValue: bookRepo },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => { await app?.close(); });

  it('rejects anonymous requests and incorrect prefix', async () => {
    await request(app.getHttpServer()).get('/api/books').expect(401);
    await request(app.getHttpServer()).get('/books').expect(404);
  });
  it('registers accounts and returns the real access token without password', async () => {
    const a = await request(app.getHttpServer()).post('/api/auth/register').send({ name: 'Reader A', email: 'a@example.test', password }).expect(201);
    const b = await request(app.getHttpServer()).post('/api/auth/register').send({ name: 'Reader B', email: 'b@example.test', password }).expect(201);
    tokenA = a.body.access_token; tokenB = b.body.access_token; userA = a.body.user.id;
    expect(tokenA).toBeTruthy(); expect(tokenB).toBeTruthy(); expect(a.body.user.password).toBeUndefined();
    expect(users[0].password).not.toBe(password);
  });
  it('accepts login and profile, rejects wrong credentials and duplicate email', async () => {
    const login = await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'a@example.test', password }).expect(200);
    tokenA = login.body.access_token;
    const profile = await request(app.getHttpServer()).get('/api/auth/profile').set('Authorization', 'Bearer ' + tokenA).expect(200);
    expect(profile.body.user.id).toBe(userA); expect(profile.body.user.password).toBeUndefined();
    await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'a@example.test', password: 'wrong-password' }).expect(401);
    await request(app.getHttpServer()).post('/api/auth/register').send({ name: 'Duplicate', email: 'a@example.test', password }).expect(409);
  });
  it('rejects forged owner and invalid token, creates and lists only the authenticated user books', async () => {
    await request(app.getHttpServer()).post('/api/books').send(payload).expect(401);
    await request(app.getHttpServer()).get('/api/books').set('Authorization', 'Bearer invalid').expect(401);
    await request(app.getHttpServer()).post('/api/books').set('Authorization', 'Bearer ' + tokenA).send({ ...payload, userId: 999 }).expect(400);
    const created = await request(app.getHttpServer()).post('/api/books').set('Authorization', 'Bearer ' + tokenA).send(payload).expect(201);
    bookId = created.body.id;
    expect(created.body.userId).toBe(userA);
    const listed = await request(app.getHttpServer()).get('/api/books').set('Authorization', 'Bearer ' + tokenA).expect(200);
    expect(listed.body.map((b: Book) => b.id)).toEqual([bookId]);
    const other = await request(app.getHttpServer()).get('/api/books').set('Authorization', 'Bearer ' + tokenB).expect(200);
    expect(other.body).toEqual([]);
    await request(app.getHttpServer()).get('/api/books/' + bookId).set('Authorization', 'Bearer ' + tokenB).expect(404);
  });
});
