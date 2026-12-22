import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ClubMember } from '../src/clubs/entities/club-member.entity';
import {
  apiControllers,
  createApiDocument,
  validatorSchema,
} from '../src/docs/api-contract';
import { CreateClubDto } from '../src/clubs/dto/create-club.dto';
import { CreateMeetingDto } from '../src/clubs/dto/create-meeting.dto';
import { UpdateBookDto } from '../src/books/dto/update-book.dto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
describe('FS48 OpenAPI contract generated from the actual controllers', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const serviceTypes = [
      ...new Set(
        apiControllers.flatMap(
          (c) => Reflect.getMetadata('design:paramtypes', c) ?? [],
        ),
      ),
    ];
    const module = await Test.createTestingModule({
      controllers: apiControllers,
      providers: [
        ...serviceTypes.map((provide) => ({ provide, useValue: {} })),
        { provide: getRepositoryToken(ClubMember), useValue: {} },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });
  it('validates required/optional DTO fields and enum constraints', () => {
    const schema = validatorSchema(CreateClubDto);
    expect(schema.required).toContain('name');
    expect(schema.required).not.toContain('avatarUrl');
    expect(schema.properties?.visibility).toMatchObject({
      enum: ['PUBLIC', 'PRIVATE'],
    });
    expect(validatorSchema(UpdateBookDto).required).toEqual([]);
  });
  it('documents every actual operation, protected/public routes, idempotency and schemas', async () => {
    const doc = await createApiDocument(app),
      paths = doc.paths,
      schemas = doc.components?.schemas;
    expect(Object.keys(paths).length).toBeGreaterThan(50);
    expect(paths['/api/auth/login'].post?.security).toEqual([]);
    expect(paths['/api/notifications/installation'].delete?.security).toEqual(
      [],
    );
    expect(paths['/api/clubs/{id}'].get?.security).toEqual([{ bearer: [] }]);
    expect(paths['/api/clubs/{clubId}/books'].post?.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Idempotency-Key', in: 'header' }),
      ]),
    );
    expect(paths['/api/auth/refresh'].post?.requestBody).toMatchObject({
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/CredentialDto' },
        },
      },
    });
    expect(schemas?.CredentialDto).toMatchObject({
      required: ['token'],
      properties: { token: { writeOnly: true } },
    });
    expect(schemas?.ClubDetail).toBeDefined();
    expect(paths['/api/clubs/{clubId}/cover'].post?.security).toEqual([{ bearer: [] }]);
    expect(paths['/api/clubs/{clubId}/cover'].get?.responses['200']).toMatchObject({content:{'image/jpeg':{schema:{type:'string',format:'binary'}}}});
    expect(paths['/api/clubs/{clubId}/members/{memberId}/promote'].post?.security).toEqual([{ bearer: [] }]);
    expect(validatorSchema(CreateMeetingDto).required).toEqual([]);
    expect(paths['/api/gamification/reading-ranking'].get?.security).toEqual([{bearer:[]}]);
    expect(paths['/api/gamification/reading-ranking/participation'].patch?.security).toEqual([{bearer:[]}]);
    expect(schemas?.GlobalReadingRanking).toBeDefined();
    expect(paths['/api/users/me/avatar'].post?.requestBody).toMatchObject({content:{'multipart/form-data':{schema:{properties:{file:{format:'binary'}}}}}});
    expect(paths['/api/users/{id}/profile'].get?.security).toEqual([{bearer:[]}]);
    expect(paths['/api/users/{id}/profile/books'].get?.security).toEqual([{bearer:[]}]);
    expect(paths['/api/users/{id}/avatar'].get?.responses['200']).toMatchObject({content:{'image/jpeg':{schema:{format:'binary'}}}});
    expect(schemas?.ClubSummary).toMatchObject({properties:{isMember:{type:'boolean'}}});
    const serialized = JSON.stringify(doc, null, 2) + '\n';
    for (const match of serialized.matchAll(
      /"#\/components\/schemas\/([^"]+)"/g,
    ))
      expect(schemas?.[match[1]]).toBeDefined();
    const snapshot =
      process.env.OPENAPI_SNAPSHOT_PATH ??
      resolve(process.cwd(), 'docs/openapi.json');
    if (process.env.UPDATE_OPENAPI === 'true')
      writeFileSync(snapshot, serialized);
    else
      expect(JSON.parse(readFileSync(snapshot, 'utf8'))).toEqual(
        JSON.parse(serialized),
      );
  });
});
