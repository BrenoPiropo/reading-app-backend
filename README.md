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

## FS-16 a FS-18 — gamificacao e push

- XP revogavel: 2 XP por pagina distinta registrada (maximo 2000 por livro); 250 pela cobertura integral do livro, 150 por resenha por livro, 50 por insight distinto normalizado (maximo 5 por livro). Missoes de pagina usam paginas unicas e missoes de sessoes contam dias produtivos por livro. Leitura manual sem sessao nao gera XP. Dados sao auto-declarados: nao comprovam leitura real.
- Mutacoes HTTP de livros, sessoes, insights e resenhas reconciliam a projecao antes de retornar. Um worker revisa ate 25 usuarios por minuto, priorizando nunca reconciliados ou desatualizados ha 15 min. A reconciliacao usa transacao, bloqueio por usuario, upserts em lotes e remove eventos nao mais merecidos. Perfil GET faz ate 3 consultas SELECT e ranking GET apenas 1; o trabalho da reconciliacao ainda cresce com o historico. Perfis antigos sao invisiveis no XP ate a primeira reconciliacao.
- A migration 2026081200015 cria snapshots, vinculos de instalacao, leases e entregas por token. Cancela jobs antigos pendentes/processando e desativa tokens legados; usuarios devem registrar novamente.
- `POST /notifications/tokens` requer JWT, token Expo, platform, installationKey (64 hex aleatorios) e timeZone opcional. O segredo da instalacao fica hasheado no servidor; token de outra instalacao gera 409. `DELETE /notifications/tokens` requer JWT e segredo, remove apenas da conta. `DELETE /notifications/installation` permite revogacao por posse do segredo mesmo com JWT expirado, com rate limit; nao retorna dados pessoais.
- Acesso JWT continua com TTL de 1h. Vinculo push dura 30 dias e esta associado a auth_version; logout ou alteracao de credenciais invalida versao. O prazo separado permite lembretes de inatividade. Um token ja entregue ao provedor nao pode ser cancelado, e logout offline nao garante revogacao remota. Nunca incluir detalhes privados no texto de push.
- Worker desativado por padrao. Configure `NOTIFICATIONS_WORKER_ENABLED=true` apenas apos credenciais Expo/EAS, FCM/APNs e homologacao; `EXPO_ACCESS_TOKEN` opcional conforme seguranca configurada no projeto.
- Jobs usam lease de 2 minutos, claim atomicamente condicional, renovacao e recovery; entregas por instalacao armazenam ticket e consultam recibo em 15 min. A tentativa de envio tem limite de 5 com backoff; recibo ausente tem ate 96 consultas. DeviceNotRegistered invalida apenas o vinculo correspondente. Um HTTP 200/ticket nao significa entrega; somente recibo ok marca sent (aceitacao pelo servico push, nao leitura nem garantia de exibicao). Se processo cair depois de enviar mas antes de salvar o ticket, pode haver reenvio: nao existe exatamente uma entrega garantida.
- Preferencias, vinculo, versao de conta e membro de clube sao rechecados no dispatch. Lembrete de reuniao converte data/hora civil e fuso IANA para UTC, 5 minutos antes; nao envia se reuniao ja comecou. Fuso padrao America/Sao_Paulo. Inatividade exige pelo menos 24h de conta e um dia civil completo sem leitura registrada; janela local 09:00-20:00, uma notificacao/dia. readAt, nao created_at da sessao, determina a ultima leitura. Registros futuros nao contam para inatividade.
- Contrato real MySQL com provedor push fake: `node scripts/smoke-fs01.cjs --gamification-push`. Nunca executa envio real. Antes de implantar, faca backup e valide impacto da politica revogavel; scores antigos podem cair.
