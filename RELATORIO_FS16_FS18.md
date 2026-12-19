# Relatorio FS-16 a FS-18 — ReadingApp
Data: 19/12/2026. Branch fix/fs-16-fs-18-gamification-push.

## FS-16 — XP e ranking
- Politica revogavel: 2 XP/pagina distinta (maximo 2000 por livro), 250 por cobertura integral, 150 por resenha/livro, 50 por insight distinto normalizado (maximo 5 por livro). Status manual sem sessao nao gera XP. Missoes contam paginas distintas, dias produtivos por livro e conteudo existente.
- Reconciliacao sincrona apos mutacoes HTTP de livros/sessoes/insights/resenhas. Transacao, bloqueio por usuario, upsert em lotes, remocao de eventos perdidos e reversao de missoes. Worker reconcilia ate 25 contas/minuto, priorizando as nunca reconciliadas e antigas (15 min).
- GET profile usa snapshot consistente, no maximo tres SELECTs, sem escrever. Ranking usa um SELECT e nao depende de acesso ao perfil. Reconciliacao ainda le historico nas mutacoes; caso falhe, a correcao e eventual via worker.
- XP e uma recompensa de dados auto-declarados, nao prova de leitura real. Pontuacoes legadas podem diminuir.

## FS-17 — Jobs e entrega
- Claim condicional atomico, lease 2 min, renovacao, recuperacao de processamento vencido. Entregas por token/vinculo em notification_deliveries; registro de tentativas, ticket, recibo, estado e erro.
- 5 tentativas de envio com backoff exponencial; consulta de recibo apos 15 min, ate 96 consultas. Ticket aceito nao e entrega confirmada. Recibo ok marca aceito pelo provedor; DeviceNotRegistered invalida vinculo correspondente. Falha permanente nao e sucesso.
- Provedor Expo isolado e fake nos testes. O worker fica desativado por padrao. Habilitar NOTIFICATIONS_WORKER_ENABLED=true somente apos configurar credenciais.
- Limite: crash depois do envio remoto e antes de persistir ticket pode causar reenvio; nao ha garantia exatamente uma vez. Um push previamente aceito nao pode ser retraido.

## FS-18 — Preferencias e identidade
- Token vinculado a segredo aleatorio da instalacao (SHA-256 armazenado), conta, versao de autenticacao e validade; rejeita transferencia para outra instalacao. Troca de conta na mesma instalacao requer segredo, com incremento de binding_version; logout online invalida via auth_version.
- JWT de 1h continua; vinculo push separado por ate 30 dias, para permitir lembretes de inatividade. Revogacao por segredo funciona inclusive com JWT expirado. Logout offline depende de posterior conexao para revogacao remota; texto do push e generico, sem dados privados.
- Rechecagem de preferencias, membro do clube e vinculo imediatamente antes do envio. Timezone IANA (padrao America/Sao_Paulo); reunioes 5 min antes convertidas para UTC; nao envia apos inicio. Inatividade: conta com pelo menos 24h, um dia civil completo sem leitura, 09:00-20:00 local, dedup por data local, baseada em readAt.
- Mobile tem lifecycle e testes, adaptador nativo opcional e instalador. Nao ativado: registry npm inacessivel (ENOTFOUND). Usuario deve executar npm run enable:push com rede, configurar EAS project ID e FCM/APNs, e gerar development build.
- Migration 2026081200015 adiciona snapshots, fuso, identidade de instalacao, lease e tabela de entregas; desativa tokens legados e cancela jobs legados em aberto. Necessario recadastrar dispositivo.

## Validacao
- TypeScript, ESLint e build NestJS aprovados.
- 72 testes unitarios, 26 HTTP e 29 testes de logica mobile (127 total).
- Contrato real MySQL 8.0.42 descartavel: 15 migrations; XP/rank/reversao, duas instancias, lease vencido, recibo ausente e erro, backoff, token invalido, opt-out, timezone, inatividade, revogacao e troca de conta aprovados. Nenhum push real enviado.
- CI ganhou contrato fs16-fs18 com envio simulado. Sem GitHub Actions remoto, push Git ou deploy. Sem teste em dispositivo ou build Expo.
- Regressao real FS-04/05: 79 requisicoes HTTP aprovadas; zero vinculos insight/sessao inconsistentes.
