import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppController } from '../src/app.controller';
import { AppService } from '../src/app.service';

// HTTP smoke test without a live MySQL server or external services.
describe('ReadingApp HTTP (isolated)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /api/health returns the service status', async () => {
    const response = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(response.body.status).toBe('ok');
    expect(Number.isNaN(Date.parse(response.body.timestamp))).toBe(false);
  });

  it('GET /api/ready fails closed when no database is attached',async()=>{await request(app.getHttpServer()).get('/api/ready').expect(503);});
  it('GET /api returns the welcome message', async () => {
    await request(app.getHttpServer()).get('/api').expect(200).expect('Hello World!');
  });

  it('returns 404 for unknown paths', async () => {
    await request(app.getHttpServer()).get('/api/unknown').expect(404);
  });
});
