# Lethe — P0: HL-01 a HL-20

Escopo: preparar e validar localmente, sem publicar nem provisionar serviços. Um resultado local não significa homologação externa. Feed público permanece desativado; clubes somente após moderação homologada.

| ID | Entrega / critério de aceite |
|---|---|
| HL-01 | Auditoria alta/crítica dos dois lockfiles; CI bloqueia alto/crítico. Não liberar mobile com alertas residuais; atualizar SDK Expo em branch separada e repetir testes nativos. |
| HL-02 | Revisar alertas moderados e compatibilidade; nenhuma exceção silenciosa. |
| HL-03 | JWT HS256 com duração limitada, ID de sessão obrigatório em release, revogação e teste de replay. |
| HL-04 | Tokens de uso único, expiração, webhook HTTPS, segredo separado, retry após falha; confirmar e-mail real em staging. |
| HL-05 | Verificar autorização de recursos, perfis privados, avatar, clubes e exclusão de dados com duas contas. |
| HL-06 | Limites por IP/rota, 1 MB por corpo JSON, proxy confiável somente se único e API não exposta diretamente. |
| HL-07 | Avatar JPEG multipart e capa JPEG com limites existentes de tamanho/dimensões; throttle de upload e autorização. |
| HL-08 | Scan focado do Git atual e histórico; rotacionar qualquer segredo real encontrado. Scan não substitui auditoria de cofre, logs e plataformas. |
| HL-09 | Exclusão autenticada com senha e cascata; liderança exige transferência/resolução antes da exclusão. Testar também canal de solicitação externo. |
| HL-10 | Build, testes Jest/e2e e roteiro contra MySQL isolado; repetir auditoria em staging. |
| HL-11 | Compose de staging com API privada atrás do Caddy; contratar e configurar host. |
| HL-12 | MySQL gerenciado/privado, TLS com CA, conta exclusiva de menor privilégio, migration separada. |
| HL-13 | Registrar domínio/subdomínio, configurar DNS, propriedade e renovação. |
| HL-14 | Caddy com HTTPS automático, HSTS, limite de corpo; confirmar certificado real e redirecionamento. |
| HL-15 | Separação de DB/segredos, preflight de configuração, exemplos sem credenciais; staging e produção independentes. |
| HL-16 | Injetar segredos de cofre/arquivo restrito, nunca no Git nem no bundle Expo. |
| HL-17 | Avatares e capas armazenados no MySQL existente: persistência entre reinícios do container se DB externo persistente; backup inclui blobs. |
| HL-18 | Backup cifrado autenticado, conexão MySQL remota TLS VERIFY_IDENTITY, agendamento já disponível em ops; destino externo e alerta pendentes. |
| HL-19 | Restore-test limitado a banco local descartável vazio. Comparar contagens, imagens, sessões e fluxos; repetir com cópia de staging e medir RTO/RPO. |
| HL-20 | CI com scanner, testes, auditoria, build e artefatos; entrega/deploy automático externo deliberadamente não habilitado. |

## Preparar staging quando houver infraestrutura

1. Criar host Linux com Docker Compose; MySQL 8 privado com schema `readingapp_staging` e usuário da aplicação limitado a leitura/escrita do schema. Criar usuário separado para migrations/DDL. Não expor porta MySQL à internet. Obter CA oficial do banco. Registrar DNS do subdomínio API para o servidor, permitindo apenas portas HTTP/HTTPS; restringir SSH.
2. Copiar `.env.staging.example` para arquivo fora do checkout, e restringir acesso ao operador/serviço. Configurar `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_TLS_CA`, `JWT_SECRET`, `CORS_ORIGINS`, `ACCOUNT_MAIL_WEBHOOK_URL`, `ACCOUNT_MAIL_WEBHOOK_SECRET`, `TRUST_PROXY_HOPS=1`. Usar segredos independentes aleatórios gerados pelo cofre; `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` gera um valor local. Nunca copiar para chat, CLI arguments ou repositório. A CA deve estar legível pelo container sem incluir a chave privada.
3. No arquivo protegido, acrescentar `STAGING_ENV_FILE` com caminho absoluto para ele próprio, `MYSQL_CA_FILE` com caminho absoluto da CA no host e `LETHE_API_DOMAIN` com hostname real (sem protocolo). Configurar provedor de e-mail com remetente verificado e adaptador do webhook conforme docs/FS36_FS43_RUNBOOK.md. Não retornar tokens ao app nem registrar corpos de mensagens.
4. Validar configuração a partir da raiz do backend (Node 22). Exemplo para operador, não executado pela auditoria:

```sh
node --env-file=/secure/staging.env scripts/preflight-release.cjs
docker compose --env-file /secure/staging.env -f ops/compose.staging.yaml config --quiet
docker compose --env-file /secure/staging.env -f ops/compose.staging.yaml build api
```

5. Com backup e aprovação, executar migration no staging com credencial DDL temporária e `STAGING_ENV_FILE` apontando para um arquivo protegido de migration, sem substituir o arquivo de execução. Exemplo (Linux):

```sh
STAGING_ENV_FILE=/secure/staging-migration.env docker compose --env-file /secure/staging.env -f ops/compose.staging.yaml run --rm --no-deps api node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
docker compose --env-file /secure/staging.env -f ops/compose.staging.yaml up -d
```

6. Testar `https://<dominio>/api/health` e `/api/ready`, certificado, acesso direto negado, origem HTTPS correta e cabeçalhos. Conferir rate limiting de dois clientes, e-mail real de recuperação/verificação, privacidade, revogação, fotos, exclusão e logs sem segredos. Configurar Expo preview somente com URL HTTPS real. Nenhum APK/AAB é gerado por esse procedimento.
7. Repetir usando infraestrutura independente para produção somente após aprovação. Não reutilizar segredos nem banco de staging.

## Backup e restauração

- Configurar `ops/backup.env.example`, `readingapp-backup.service` e `readingapp-backup.timer` em host restrito; um usuário de backup com permissões mínimas de leitura do banco e acesso à CA. O arquivo cifrado deve permanecer em storage privado, redundante, com retenção (ex.: 7 diários e 4 semanais), chave separada e alerta de falha. Nunca versionar `.enc`, SQL ou segredos.
- `node scripts/backup-release.cjs backup /caminho/privado/backup.enc`; `node scripts/backup-release.cjs verify /caminho/privado/backup.enc`. Validar integridade e cópia offsite. A rotina de restore-test exige APP_ENV=development, MySQL de loopback, schema `readingapp_restore_*` vazio e distinto da origem. Não usar contra banco real.
- Medir duração do backup e restore, comparar tabelas, registros de leitura, imagens e exclusões (reaplicar exclusões ocorridas após o backup antes de disponibilizar dados). Meta inicial sugerida RPO 24h e RTO 4h; não são métricas medidas.

## Checagens locais

Backend: `npm ci --legacy-peer-deps`, `npm run build`, `npm test -- --runInBand`, `npm run test:e2e -- --runInBand`, `npm run lint`, `npm audit --omit=dev`, `node --test scripts/test-preflight-release.cjs scripts/test-backup-release.cjs`, `node scripts/check-secrets.cjs --history`, `node scripts/verify-reading-ranking-local.cjs` (Windows, MySQL instalado; instância e dados artificiais descartáveis). Mobile: `npm ci --legacy-peer-deps`, `npm run typecheck`, `npm test`, `npm run export:android`, `npm audit --omit=dev`, `node scripts/check-secrets.cjs --history`.

O workflow não faz deploy; apenas produz artefatos após todos os gates. O bundle JS não equivale a APK/AAB assinado. A aprovação final e a infraestrutura externa continuam necessárias.

## Evidências da rodada local (22/12/2026)

- Backend: auditoria npm de 3 moderados para 0 alertas; build, lint, 24 suítes unitárias (114 testes na execução integral) e 4 suítes e2e (29 testes) passaram. Os testes de preflight e backup passaram (4 casos). MySQL 8.0.42 descartável: 22 migrations, autorização, privacidade, upload, replay de refresh/recuperação, exclusão, HTTP 413, throttling 429, dump cifrado e restore em schema isolado com seis contagens iguais e bytes de avatar conferidos.
- Mobile: 116 testes, typecheck e export Android concluídos. Auditoria de 31 para 25 alertas (20 altos e 5 moderados), remanescentes principalmente na cadeia Expo/Metro, dependências de parsing de URLs/XML/CSS e ferramentas de build. Não usar `npm audit fix --force`; o SDK exige migração compatível e homologação em aparelhos. O gate de CI permanece reprovado até tratar os altos.
- Scan focado no conteúdo versionado e histórico Git disponível dos dois projetos sem candidatos de alta confiança. Ele não garante ausência de todos os formatos de credenciais, nem cobre histórico remoto não disponível localmente.
- Não foram testados DNS, SMTP/webhook real, certificado, MySQL remoto, APK/AAB assinado, execução Docker de staging, storage offsite ou deploy. Não foi executada migration no banco cotidiano.
