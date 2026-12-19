# Estado de release e ambientes (FS-27 a FS-29)

## Backend
- Node 22 e MySQL 8.0; nao usar o banco real nos testes.
- Copie .env.example para .env e configure DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD e um JWT_SECRET aleatorio (minimo 32 caracteres). Para Compose, configure tambem MYSQL_ROOT_PASSWORD. Nao versionar .env.
- Instale: `npm ci --legacy-peer-deps`. Valide: `npm run typecheck`, `npm run lint`, `npm test -- --runInBand`, `npm run test:e2e -- --runInBand`, `npm run build`.
- Dev: `npm run migration:run` e `npm run start:dev`. Producao: `npm run build`, `npm run start:prod` (aplica migrations). Use um runner de migrations por vez.
- Compose local (banco novo persistente, portas apenas locais): `docker compose up --build -d`. Verifique `http://localhost:3000/api/health` (liveness) e `/api/ready` (MySQL). Nao remova volumes com dados importantes.
- CI executa testes HTTP/unitarios, compilacao, contratos reais descartaveis e auditoria de dependencias. O workflow precisa ser executado no GitHub apos push; nao presumir que esteja verde.
- Homologacao/produçao: reverse proxy HTTPS, segredo injetado, DB privado, backups testados, usuario separado para migrations, escala de workers controlada; nao publicar diretamente porta do Compose. CORS restrito a origens autorizadas.

## FS-28: backup e recuperacao
- Testado com MySQL 8.0.42 descartavel: 16 migrations em schema vazio; rollback 16, upgrade 15→16 preserva metas e restaura dados em schema distinto. Dump e restauracao com mysqldump/mysql, contagens em 8 tabelas e FK negativa.
- Script `scripts/fs28-migration-backup.cjs` recebe conexao estritamente descartavel localhost com nome readingapp_fs*, schema de destino diferente e fixture sintetica. Nunca usar em banco real.
- Antes de cada release: ensaiar copia anonimizada, comparar checksums e integridade referencial, tempo de restore, migrations e health. Fazer backup antes da migracao e testar restauracao em outro ambiente. DDL MySQL nao e inteiramente transacional; se falhar, interromper deploy e recuperar do backup. Rollbacks antigos podem destruir dados; nao executar automaticamente.
- Para producao, configurar rotina de backup criptografado, controle de acesso, rotacao e retencao aprovada; nao guardar dumps em Git. O ensaio local nao prova recuperacao de dados reais.

## Checklist
[ ] CI verde no remoto; [ ] backup aprovado; [ ] Docker build e smoke; [ ] Android APK/AAB; [ ] HTTPS e CORS; [ ] teste em aparelho; [ ] privacidade e observabilidade revisadas.
