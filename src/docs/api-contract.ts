import { INestApplication } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { getMetadataStorage } from 'class-validator';
import type {
  OpenAPIObject,
  SchemaObject,
  ReferenceObject,
} from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import { AppController } from '../app.controller';
import { AuthController } from '../auth/auth.controller';
import { BooksController } from '../books/books.controller';
import { ClubsController } from '../clubs/clubs.controller';
import { FeedController } from '../feed/feed.controller';
import { GamificationController } from '../gamification/gamification.controller';
import { InsightsController } from '../insights/insights.controller';
import { NotificationsController } from '../notifications/notifications.controller';
import { ReviewsController } from '../reviews/reviews.controller';
import { SessionsController } from '../sessions/sessions.controller';
import { UsersController } from '../users/users.controller';
import { ReadingGoalsDto } from '../users/dto/reading-goals.dto';

export const apiControllers = [
  AppController,
  AuthController,
  BooksController,
  ClubsController,
  FeedController,
  GamificationController,
  InsightsController,
  NotificationsController,
  ReviewsController,
  SessionsController,
  UsersController,
];
const methods = ['get', 'post', 'patch', 'delete', 'put'] as const;
const ref = (name: string): ReferenceObject => ({
  $ref: '#/components/schemas/' + name,
});
const str: SchemaObject = { type: 'string' },
  num: SchemaObject = { type: 'number' },
  int: SchemaObject = { type: 'integer' },
  bool: SchemaObject = { type: 'boolean' },
  nullableStr: SchemaObject = { type: 'string', nullable: true },
  nullableInt: SchemaObject = { type: 'integer', nullable: true };
const arr = (items: SchemaObject | ReferenceObject): SchemaObject => ({
  type: 'array',
  items,
});
const obj = (
  properties: Record<string, SchemaObject | ReferenceObject>,
  required = Object.keys(properties),
): SchemaObject => ({ type: 'object', properties, required });
const page = (item: string): SchemaObject =>
  obj({ items: arr(ref(item)), nextCursor: nullableStr });
const identity = obj({ id: int, name: str,avatarUrl:nullableStr },['id','name']);
const responseSchemas: Record<string, SchemaObject> = {
  Error: obj({ statusCode: int, message: { oneOf: [str, arr(str)] } }, [
    'statusCode',
    'message',
  ]),
  AuthSession: obj({
    user: obj({ id: int, name: str, email: str }),
    access_token: str,
    refresh_token: str,
  }),
  Profile: obj({
    message: str,
    user: obj({ id: int, name: str, email: str, emailVerified: bool }),
  }),
  ReadingMetrics: obj({
    position: int,
    pagesRead: int,
    uniquePagesRead: int,
    unreadPages: int,
  }),
  ReadingGoalSummary: obj({
    today:str,timeZone:str,goals:arr(obj({period:{type:'string',enum:['daily','weekly','monthly']},start:str,end:str,target:nullableInt,pagesRead:int,remaining:nullableInt,completed:bool})),
  }),
  ReaderProfile:obj({id:int,name:str,bio:nullableStr,avatarUrl:nullableStr,publicProfile:bool,goals:{type:'array',nullable:true,items:obj({period:str,start:str,end:str,target:nullableInt,pagesRead:int,remaining:nullableInt,completed:bool})},totalXp:nullableInt,currentStreak:nullableInt,longestStreak:nullableInt}),
  ReaderBook:obj({id:int,title:str,author:str,coverUrl:nullableStr,status:str,isbn:nullableStr,editionKey:nullableStr}),
  ReaderBookPage:page('ReaderBook'),
  PrivateUser:obj({id:int,name:str,email:str,bio:nullableStr,avatarUrl:nullableStr,readingProfilePublic:bool,emailVerified:bool,publicProfile:bool,readingRankingEnabled:bool,theme:str,dailyGoalPages:int,weeklyGoalPages:nullableInt,monthlyGoalPages:nullableInt,clubNotificationsEnabled:bool,readingRemindersEnabled:bool,timeZone:str,createdAt:str,books:arr(ref('Book'))},['id','name','email','bio','avatarUrl','readingProfilePublic']),
  Book: obj(
    {
      id: int,
      userId: int,
      title: str,
      author: str,
      totalPages: int,
      currentPage: int,
      status: str,
      coverUrl: nullableStr,
      isbn: nullableStr,
      editionKey: nullableStr,
      createdAt: str,
      readingMetrics: ref('ReadingMetrics'),
    },
    [
      'id',
      'userId',
      'title',
      'author',
      'totalPages',
      'currentPage',
      'status',
      'coverUrl',
      'createdAt',
    ],
  ),
  Session: obj({
    id: int,
    bookId: int,
    startPage: int,
    endPage: int,
    durationMinutes: nullableInt,
    readAt: str,
    createdAt: str,
  }),
  Insight: obj({
    id: int,
    bookId: int,
    sessionId: nullableInt,
    page: nullableInt,
    content: str,
    isPublic: bool,
    createdAt: str,
  }),
  Review: obj({
    id: int,
    bookId: int,
    rating: int,
    content: str,
    isPublic: bool,
    createdAt: str,
  }),
  ClubSummary: obj({
    id: str,
    name: str,
    genre: str,
    description: nullableStr,
    visibility: { type: 'string', enum: ['PUBLIC', 'PRIVATE'] },
    readingPeriod: str,
    memberCount: int,
    isMember:bool,
    avatarUrl: nullableStr,
    coverUrl: nullableStr,
  }),
  ClubMember: obj(
    {
      id: str,
      clubId: str,
      userId: int,
      role: { type: 'string', enum: ['LEADER', 'MEMBER'] },
      joinedAt: str,
      user: identity,
    },
    ['id', 'clubId', 'userId', 'role', 'joinedAt'],
  ),
  ClubMessage: obj(
    {
      id: str,
      clubId: str,
      userId: int,
      content: str,
      createdAt: str,
      user: identity,
    },
    ['id', 'clubId', 'userId', 'content', 'createdAt'],
  ),
  ClubRank: obj({ userId: int, name: str, currentPage: int, percentage: num,avatarUrl:nullableStr },['userId','name','currentPage','percentage']),
  GlobalReadingRank: obj({id:int,name:str,pages:int,position:int,avatarUrl:nullableStr},['id','name','pages','position']),
  GlobalReadingRanking: obj({metric:{type:'string',enum:['unique_pages']},period:{type:'string',enum:['all_time','weekly','monthly']},rows:arr(ref('GlobalReadingRank')),me:obj({participating:bool,pages:int,position:nullableInt})}),
  ClubBook: obj({
    id: str,
    clubId: str,
    title: str,
    author: nullableStr,
    totalPages: int,
    coverUrl: nullableStr,
    status: str,
    startedAt: nullableStr,
    completedAt: nullableStr,
    createdAt: str,
    updatedAt: str,
  }),
  ClubGoal: obj({
    id: str,
    clubId: str,
    clubBookId: nullableStr,
    description: str,
    deadline: str,
    goalType: nullableStr,
    amount: nullableInt,
    startDate: nullableStr,
    completedUserIds: arr(int),
    createdAt: str,
  }),
  FeedPost: obj({
    id: str,
    type: { type: 'string', enum: ['resenha', 'insight'] },
    user: identity,
    book: obj({ id: int, title: str, author: str, coverUrl: nullableStr }),
    content: nullableStr,
    rating: int,
    createdAt: str,
    likes: int,
  }),
  BookPage: page('Book'),
  SessionPage: page('Session'),
  InsightPage: page('Insight'),
  ClubPage: page('ClubSummary'),
  ClubMessagePage: page('ClubMessage'),
  FeedPage: page('FeedPost'),
  ClubDetail: {
    allOf: [
      ref('ClubSummary'),
      obj(
        {
          members: arr(ref('ClubMember')),
          goals: arr(ref('ClubGoal')),
          currentReading: { allOf: [ref('ClubBook')], nullable: true },
          history: arr(ref('ClubBook')),
          readingProgress: { type: 'array', items: { type: 'object' } },
          ranking: arr(ref('ClubRank')),
          meetings: { type: 'array', items: { type: 'object' } },
          readingAuthorized: bool,
          inviteCode: nullableStr,
          inviteExpiresAt: nullableStr,
        },
        [
          'members',
          'goals',
          'currentReading',
          'history',
          'ranking',
          'meetings',
          'readingAuthorized',
        ],
      ),
    ],
  },
  BookSummary: {
    allOf: [
      ref('Book'),
      obj({
        readingMetrics: ref('ReadingMetrics'),
        sessionCount: int,
        insightCount: int,
        review: { allOf: [ref('Review')], nullable: true },
      }),
    ],
  },
};
const byOperation: Record<string, SchemaObject | ReferenceObject> = {
  UsersController_readingGoals: ref('ReadingGoalSummary'),
  UsersController_saveReadingGoals: ref('ReadingGoalSummary'),
  UsersController_readerProfile: ref('ReaderProfile'),
  UsersController_readerShelf: ref('ReaderBookPage'),
  UsersController_setReadingProfileVisibility:obj({publicProfile:bool}),
  UsersController_uploadAvatar:ref('PrivateUser'),
  UsersController_saveProfileSettings:ref('PrivateUser'),
  UsersController_blockedReaders:arr(identity),
  UsersController_blockReader:obj({blocked:bool}),
  UsersController_unblockReader:obj({blocked:bool}),
  UsersController_reportReader:obj({accepted:bool}),
  UsersController_findOne:ref('PrivateUser'),
  UsersController_update:ref('PrivateUser'),
  AuthController_register: ref('AuthSession'),
  AuthController_login: ref('AuthSession'),
  AuthController_refresh: ref('AuthSession'),
  AuthController_getProfile: ref('Profile'),
  BooksController_create: ref('Book'),
  BooksController_addExternal: ref('Book'),
  BooksController_findAll: arr(ref('Book')),
  BooksController_shelfPage: ref('BookPage'),
  BooksController_summary: ref('BookSummary'),
  BooksController_findOne: ref('Book'),
  BooksController_update: ref('Book'),
  SessionsController_create: ref('Session'),
  SessionsController_page: ref('SessionPage'),
  SessionsController_findAll: arr(ref('Session')),
  SessionsController_findOne: ref('Session'),
  SessionsController_update: ref('Session'),
  InsightsController_create: ref('Insight'),
  InsightsController_page: ref('InsightPage'),
  InsightsController_find: arr(ref('Insight')),
  InsightsController_update: ref('Insight'),
  ReviewsController_create: ref('Review'),
  ReviewsController_find: ref('Review'),
  ReviewsController_update: ref('Review'),
  ClubsController_publicPage: ref('ClubPage'),
  ClubsController_minePage: ref('ClubPage'),
  ClubsController_findPublic: arr(ref('ClubSummary')),
  ClubsController_create: ref('ClubDetail'),
  ClubsController_joinPublic: ref('ClubDetail'),
  ClubsController_find: ref('ClubDetail'),
  ClubsController_update: ref('ClubDetail'),
  ClubsController_uploadCover: ref('ClubDetail'),
  ClubsController_promote: obj({promoted:bool}),
  ClubsController_join: ref('ClubMember'),
  ClubsController_addBook: ref('ClubBook'),
  ClubsController_messagesPage: ref('ClubMessagePage'),
  ClubsController_messages: arr(ref('ClubMessage')),
  ClubsController_message: ref('ClubMessage'),
  ClubsController_goal: ref('ClubGoal'),
  ClubsController_completeGoal: ref('ClubGoal'),
  GamificationController_readingRanking: ref('GlobalReadingRanking'),
  GamificationController_setRankingParticipation: obj({participating:bool}),
  FeedController_page: ref('FeedPage'),
};
/** Derive DTO properties from the runtime validator used by the actual ValidationPipe. */
type DtoConstructor = new (...args: never[]) => object;
export function validatorSchema(dto: DtoConstructor): SchemaObject {
  if(dto===ReadingGoalsDto)return obj({daily:{type:'integer',minimum:1,maximum:500},weekly:{type:'integer',minimum:1,maximum:3500,nullable:true},monthly:{type:'integer',minimum:1,maximum:15500,nullable:true}});
  const metadata = getMetadataStorage().getTargetValidationMetadatas(
    dto,
    '',
    false,
    false,
  );
  const properties: Record<string, SchemaObject> = {},
    required: string[] = [];
  for (const field of new Set(metadata.map((m) => m.propertyName))) {
    const rules = metadata.filter((m) => m.propertyName === field),
      optional = rules.some((m) => m.type === 'conditionalValidation');
    const schema: SchemaObject = { type: 'string' };
    for (const r of rules) {
      const first = r.constraints?.[0];
      switch (r.name) {
        case 'isInt':
          schema.type = 'integer';
          break;
        case 'isNumber':
          schema.type = 'number';
          break;
        case 'isBoolean':
          schema.type = 'boolean';
          break;
        case 'min':
          schema.minimum = first;
          break;
        case 'max':
          schema.maximum = first;
          break;
        case 'isPositive':
          schema.minimum = 0;
          schema.exclusiveMinimum = true;
          break;
        case 'minLength':
          schema.minLength = first;
          break;
        case 'maxLength':
          schema.maxLength = first;
          break;
        case 'isEmail':
          schema.format = 'email';
          break;
        case 'isUrl':
          schema.format = 'uri';
          break;
        case 'matches':
          if (first instanceof RegExp) schema.pattern = first.source;
          break;
        case 'isEnum':
          schema.enum = r.constraints?.[1] ?? Object.values(first);
          break;
        case 'isIn':
          schema.enum = first;
          break;
        case 'isOptional':
          schema.nullable = true;
          break;
      }
    }
    if (schema.enum?.every((v) => typeof v === 'number'))
      schema.type = 'number';
    if (/password|token|installationKey/i.test(field)) schema.writeOnly = true;
    if(dto.name==='UpdateUserDto'&&field==='bio')schema.nullable=true;
    if(dto.name==='UpdateUserDto'&&field==='avatarUrl'){schema.nullable=true;schema.enum=[null];}
    if(dto.name==='ProfileSettingsDto'&&field==='avatarBase64')schema.nullable=true;
    properties[field] = schema;
    if (!optional) required.push(field);
  }
  return { ...obj(properties, required), additionalProperties: false };
}
export function enrichApiDocument(document: OpenAPIObject) {
  document.components ??= {};
  document.components.schemas = {
    ...document.components.schemas,
    ...responseSchemas,
  };
  for (const [path, route] of Object.entries(document.paths))
    for (const method of methods) {
      const op = route[method];
      if (!op) continue;
      const controller = apiControllers.find((c) =>
        op.operationId?.startsWith(c.name + '_'),
      );
      if (!controller) throw Error('Undocumented controller ' + path);
      const name = op.operationId!.slice(controller.name.length + 1),
        handler = Object.getOwnPropertyDescriptor(
          controller.prototype,
          name,
        )?.value;
      if (!handler) throw Error('Undocumented operation ' + path);
      op.tags = [controller.name.replace('Controller', '')];
      op.security = Reflect.getMetadata(IS_PUBLIC_KEY, handler)
        ? []
        : [{ bearer: [] }];
      op.description ??= op.security.length
        ? 'Sessão autenticada. Recursos privados exigem titularidade ou associação ao clube; ações de liderança exigem papel LEADER.'
        : 'Rota pública; limites de requisição e validação continuam aplicáveis.';
      const args: Record<string, { index: number; data?: string }> =
        Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, name) ?? {};
      const types: DtoConstructor[] =
        Reflect.getMetadata('design:paramtypes', controller.prototype, name) ??
        [];
      for (const [key, arg] of Object.entries(args)) {
        if (key.startsWith(RouteParamtypes.BODY + ':') && types[arg.index]) {
          const dto = types[arg.index],
            schema = validatorSchema(dto);
          document.components.schemas[dto.name] = schema;
          op.requestBody = {
            required: true,
            content: { 'application/json': { schema: ref(dto.name) } },
          };
        }
        if (
          key.startsWith(RouteParamtypes.HEADERS + ':') &&
          arg.data === 'idempotency-key'
        ) {
          op.parameters = (op.parameters ?? []).filter(
            (p) => !('name' in p && p.name.toLowerCase() === 'idempotency-key'),
          );
          op.parameters.push({
            name: 'Idempotency-Key',
            in: 'header',
            required: false,
            description:
              'Reutilize a mesma chave para repetir o mesmo payload; conflito retorna 409.',
            schema: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,80}$' },
          });
        }
      }
      for (const param of op.parameters ?? [])
        if ('name' in param && param.in === 'query') {
          param.required = false;
          if (param.name === 'q') param.schema = {type:'string',maxLength:120};
          if (param.name === 'status' && path.endsWith('/books/page')) param.schema = {type:'string',enum:['to_read','reading','paused','finished']};
          if (param.name === 'status' && path.endsWith('/profile/books')){param.required=true;param.schema={type:'string',enum:['to_read','reading','finished']};}
          if (param.name === 'limit')
            param.schema = {
              type: 'integer',
              minimum: 1,
              maximum: 100,
              default: path.endsWith('/leaderboard') ? 20 : 25,
            };
        }
      const success = Object.keys(op.responses).find((k) => /^2\d\d$/.test(k));
      const schema = byOperation[op.operationId!];
      if (success && success !== '204' && schema)
        op.responses[success] = {
          description: 'Sucesso',
          content: { 'application/json': { schema } },
        };
      if(success&&op.operationId==='ClubsController_cover')op.responses[success]={description:'Capa JPEG autenticada',content:{'image/jpeg':{schema:{type:'string',format:'binary'}}}};
      if(success&&op.operationId==='UsersController_avatar')op.responses[success]={description:'Avatar JPEG autenticado',content:{'image/jpeg':{schema:{type:'string',format:'binary'}}}};
      if(op.operationId==='UsersController_uploadAvatar')op.requestBody={required:true,content:{'multipart/form-data':{schema:obj({file:{type:'string',format:'binary',description:'JPEG de ate 300 KB'}})}}};
      for (const [code, description] of [
        ['400', 'Entrada inválida'],
        ['401', 'Credencial ausente, inválida ou expirada'],
        ['403', 'Sem permissão'],
        ['404', 'Recurso não encontrado ou não acessível'],
        ['409', 'Conflito'],
        ['429', 'Limite de requisições'],
        ['500', 'Falha interna'],
        ['503', 'Dependência indisponível'],
      ]) {
        if (code === '401' && !op.security.length && !path.includes('/auth/'))
          continue;
        op.responses[code] ??= {
          description,
          content: { 'application/json': { schema: ref('Error') } },
        };
      }
    }
  return document;
}
export async function createApiDocument(app: INestApplication) {
  const { DocumentBuilder, SwaggerModule } = await import('@nestjs/swagger');
  const config = new DocumentBuilder()
    .setTitle('ReadingApp API')
    .setDescription(
      'Contratos HTTP do ReadingApp. Datas civis AAAA-MM-DD; timestamps ISO 8601; cursor opaco.',
    )
    .setVersion('1.1')
    .addBearerAuth()
    .build();
  return enrichApiDocument(SwaggerModule.createDocument(app, config));
}
