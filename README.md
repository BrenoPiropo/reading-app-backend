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

### Politica de autenticacao e convites (FS-12 a FS-15)

- Configure `JWT_SECRET` com um segredo aleatorio exclusivo (no minimo 32 caracteres), inclusive em desenvolvimento. Nao use o placeholder do exemplo. `NODE_ENV` aceita apenas development, test e production.
- `JWT_TTL_SECONDS` padrao 3600; intervalo 300 a 3600. Nao ha refresh token: apos a expiracao e necessario autenticar novamente. Tokens antigos sem claim version ficam invalidos.
- `POST /api/auth/logout` (204) revoga todos os tokens ja emitidos para a conta, inclusive em outros aparelhos. Alterar email ou senha tambem revoga as sessoes. O mobile apaga as credenciais locais mesmo sem conexao; a revogacao no servidor depende da entrega do pedido.
- Cadastro e login limitados a 5 requisicoes/minuto por IP e rota nesta instancia. Para multiplas replicas, configurar armazenamento distribuido e estrategia confiavel de IP no proxy antes de publicar.
- Novas senhas: 8 a 72 caracteres e no maximo 72 bytes UTF-8, maiuscula, minuscula e digito/simbolo. Hash bcrypt custo 12. Para alterar email/senha, envie `currentPassword` junto do campo novo em PATCH /api/users/:id; resposta nao inclui hash, senha ou versao de autenticacao.
- Convites privados: 12 caracteres hexadecimais aleatorios, validade 24 horas, reutilizaveis enquanto validos. Somente lider pode rotacionar (`POST /api/clubs/:clubId/invite/rotate`) ou revogar (`DELETE /api/clubs/:clubId/invite`). Mudanca para PUBLIC invalida convite; mudanca para PRIVATE gera novo convite sem remover membros existentes. A migration 2026081200014 revoga convites antigos; lideres devem gerar novos.
- Antes de iniciar uma instalacao existente, aplique a migration 2026081200014 (em producao migrations sao executadas automaticamente). Backup e homologacao antes do deploy. O rollback de schema nao recupera codigos revogados.

O contrato integrado `scripts/fs12-fs15-contract.cjs` roda no CI com MySQL descartavel, via `node scripts/smoke-fs01.cjs --security-clubs`.
