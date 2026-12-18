# ReadingApp Backend

API NestJS 11 do ReadingApp, com MySQL, JWT, ownership por usuário, migrations e proteção HTTP.

## Desenvolvimento

1. Copie `.env.example` para `.env` e preencha os valores.
2. Crie o banco configurado em `DB_NAME`.
3. Execute:

```bash
npm ci --legacy-peer-deps
npm run migration:run
npm run start:dev
```

A API fica em `http://localhost:3000/api`. Em desenvolvimento, a documentação fica em `/docs`; em produção ela é omitida da imagem por segurança de dependências.

## Validação

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm audit --omit=dev --audit-level=high
```

## Produção

Variáveis obrigatórias: `NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET` (mínimo 32 caracteres) e `CORS_ORIGINS`.

```bash
docker build -t reading-app-api .
docker run --env-file .env -p 3000:3000 reading-app-api
```

O container roda como usuário não privilegiado, executa migrations ao iniciar e oferece health check em `/api/health`.

## Segurança

Todas as rotas são autenticadas por padrão. Apenas health, raiz, login e cadastro são públicas. A identidade vem exclusivamente do JWT; recursos são filtrados por proprietário.
