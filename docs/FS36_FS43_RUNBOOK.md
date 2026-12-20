# FS-36 a FS-43 — operação e critérios de aceite

## FS-37/38: contas
- Migration 17 adiciona sessões de 30 dias (prazo absoluto), credenciais rotativas SHA-256 e códigos de conta de 30 minutos. JWT mantém TTL existente (300–3600 s). Reutilização de refresh revoga a sessão; alteração de senha/e-mail invalida a versão de autenticação. Os JWT legados sem sid permanecem aceitos até expirar, com a revogação global legada.
- Rotas públicas com DTOs: POST /api/auth/refresh, /revoke (campo token), /forgot-password, /request-verification (email), /reset-password (token,password), /verify-email (token).
- Configure ACCOUNT_MAIL_WEBHOOK_URL (HTTPS, destino sob controle do operador) e ACCOUNT_MAIL_WEBHOOK_SECRET fora do Git. O gateway deve enviar por e-mail o código e instruções para inseri-lo na tela indicada; não registrar o corpo, código, endereço ou credencial. Contrato JSON: email, purpose (reset/verify), token, expiresInMinutes. Validar os casos real, expirado, reutilizado, falha e limite. A resposta pública é genérica; entrega ainda não homologada. Enquanto o gateway não existe, retorna 503 para todos. Há risco residual de inferência por latência; antes de produção, usar fila durável de entrega e resposta uniforme.
- Refresh rotativo tem comportamento fail-closed: se a resposta se perder depois do commit, o reenvio revoga a sessão. O cliente deve fazer novo login. Não salvar tokens em logs.
- Aplicar migration com backup e checkout limpo antes de iniciar a nova API. Para ambiente local: npm run migration:run; npm run build. Não utilizar banco de produção para o contrato de testes.

## FS-41: retenção e liderança
- POST /api/clubs/:clubId/leadership/:memberId (UUID do membro, não id numérico do usuário). Só líder atual e membro do mesmo clube. Transação com lock do clube; uma liderança preservada.
- node scripts/auth-retention.cjs faz inventário somente leitura de códigos expirados e sessões vencidas há mais de 30 dias. Com aprovação explícita, RETENTION_AUTH_APPROVED=true e --apply processam lotes de até 1000 registros. Não executado em ambiente real.
- Proposta (não aprovada): logs operacionais 30 dias, backups criptografados 30 dias, credenciais expiradas conforme script. Revisar suporte, responsável, retenção de logs e backups, registro mínimo de exclusões e reaplicação após restore antes de habilitar a automação. Não restaurar para produção sem verificar o registro de exclusões; ainda não existe ledger aprovado. Não expurgar registros de usuários ou backups automaticamente.

## FS-42: push
- Worker e recibos Expo já implementados. Novo vínculo com auth_session_id impede uso de token ligado a sessão revogada, mesmo que a versão global não tenha mudado. Notificações genéricas não contêm dados privados.
- Mobile: npm run enable:push instala módulos oficiais da versão Expo, ativa adapter e plugin; configure EXPO_PUBLIC_EAS_PROJECT_ID e FCM/APNs para o projeto correto, gere build de desenvolvimento/preview e use Android físico (Expo Go não é homologação). Habilite NOTIFICATIONS_WORKER_ENABLED=true apenas na API de homologação. Não houve acesso npm nem credenciais EAS/FCM; não ativado.
- Testar permissão negada, preferência off, refresh, logout, troca de conta, token inválido e recibo. Logout offline é best-effort; conteúdo genérico e validade do vínculo reduzem risco, mas não garantem revogação imediata sem rede.

## FS-43: runbook
- OPERATIONS_MONITOR_ENABLED=true ativa logs de janela de 5 minutos e checagem de backlog/DB a cada minuto. Registro agregado, sem IDs, caminhos, tokens, corpo ou endereço.
- OPERATIONS_WEBHOOK_URL e OPERATIONS_WEBHOOK_SECRET configuram gateway HTTPS para a equipe autorizada; só enviar alertas agregados. Repetição do mesmo alerta a cada 15 min no máximo; falha de entrega é registrada sem detalhes sensíveis. Métricas locais em memória, limitadas a 10 mil amostras e reiniciadas no restart.
- HTTP_5XX_RATE: >=5% de 5xx em >=10 requests; HTTP_LATENCY: p95 >=1000ms em >=10 requests; DB_UNAVAILABLE: consulta de saúde/backlog falhou; PUSH_BACKLOG: >=100 jobs atrasados mais de 5 min.
- Operador: consultar saúde /api/health e /api/ready, comparar métricas e logs, verificar deploy/migrations/DB/worker, conter regressão e registrar resolução. Monitor externo de disponibilidade deve verificar HTTPS mesmo quando a API estiver desligada; não existe ainda.
- Provar entrega do alerta sintético em homologação e painel externo com retenção aprovada. Testes unitários verificam regras, não entrega externa.

## FS-36
- npm run test:cov -- --runInBand; npm run test:e2e -- --runInBand.
- Contrato real: scripts/fs36-fs43-contract.cjs, exclusivamente MySQL descartável. O script rejeita banco fora do padrão sintético. A meta de 65% linhas/60% branches ainda não foi atingida. Reexecutar 10 grupos MySQL e FS-56; medir cobertura HTTP/integrada separadamente antes de homologar.
