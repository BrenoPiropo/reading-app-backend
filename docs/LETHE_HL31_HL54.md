# Lethe — HL-31 a HL-54: homologação funcional e confiabilidade

Escopo: validação local. Feed público permanece desativado; clubes em teste com contas sintéticas, sem alterar flags de produção. Nenhuma operação em banco cotidiano, provedor real ou loja. O gate do P0 continua independente.

## Matriz de aceite e evidência

| ID | Fluxo | Evidência/critério local | Próximo teste de homologação |
|---|---|---|---|
| HL-31 | Autenticação | Registro, login, refresh, replay, revogação e recuperação no MySQL isolado; teste de falha de entrega | E-mail real, logout/relogin no APK |
| HL-32 | Explorar | Busca pt priorizada, respostas inválidas, capas/fallback e falha de catálogo em testes mock | Buscar títulos reais com rede instável e teclado aberto |
| HL-33 | Estante | CRUD, paginação, autorização e opções de livro nos contratos | Criar, editar, excluir e conferir após relogar |
| HL-34 | Leitura | Sessões, contagem de páginas únicas, edição/exclusão, validação de datas e deduplicação | Registrar sessão no aparelho, conferir history e XP |
| HL-35 | Metas | Regressão de metas e multi-livro, progresso recalculado após editar/excluir | Criar metas diária, semanal, mensal pelo app |
| HL-36 | Calendário | Testes de dias civis, viradas de mês, semana e sequência | Conferir horários, semanas, mudança de fuso e tamanho de fonte |
| HL-37 | Ranking | Opt-in/out, períodos, duplicatas, bloqueio, privacidade e carga local | Dois leitores no staging, viradas de período |
| HL-38 | Clubes | Participação, convite, visibilidade, privacidade e denúncia no MySQL descartável | Entrada pública/privada, moderação operacional |
| HL-39 | Liderança | Promoção, exclusão, autorização, capa e metas no teste real | Alternar entre líder e membro no APK |
| HL-40 | Reuniões | Registro flexível, dados opcionais, permissões no teste real | Criar/editar reunião e conferir lembrete |
| HL-41 | Perfil | Bio, avatar multipart, controles de consentimento, bloqueio, leitura pública restrita | Galeria, negar permissão, trocar/remover foto, outro usuário |
| HL-42 | Sincronização | Fila persistente por conta, 503/retentativa, idempotência; sem apagar dados | Modo avião, fechar app, reconectar, repetir sem duplicar |
| HL-43 | Notificações | Política de horário, preferências e push provider mock com 503/ticket inválido; marca Lethe | Habilitar adapter Expo em APK de homologação; inscrição, recepção, cancelamento e revogação |
| HL-44 | Temas | Preferência, tokens claro/escuro e persistência em testes de código | Alternar tema e sistema/reiniciar no aparelho |
| HL-45 | Acessibilidade | Contraste core em ambos temas, alvo 48dp, redução de movimento e fallback acessível | TalkBack/VoiceOver, fontes ampliadas, teclado e foco |
| HL-46 | Crashes | RecoveryBoundary para erros React, contador local sanitizado, retry sem limpar storage | Integrar provedor de crash nativo com consentimento e testar crash de QA |
| HL-47 | Disponibilidade API | Probe independente liveness/readiness, status/latência, falha e recuperação real em loopback | Agendar probe em host externo dedicado, testar alertas por indisponibilidade |
| HL-48 | Alertas backend | Taxa 5xx, p95, backlog, DB, recursos; timeout, HTTPS e sem redirects; testes | Configurar webhook HTTPS de QA e confirmar alerta real |
| HL-49 | Recursos | RSS, heap, uptime, ocupação do event loop e limiar configurável; teste de limiar | Monitorar CPU, disco e memória do host/container (não medidos pelo processo Node) |
| HL-50 | Carga | 20 concorrentes, 500 livros, 5000 sessões, 4 rotas, 240 requisições; JSON de medição | Repetir em staging com capacidade representativa e maior duração |
| HL-51 | Falhas dos provedores | Mock de catálogo, e-mail, push, fila offline e probe; sem falso sucesso | Interromper cada provedor de QA e observar recuperação/backoff |
| HL-52 | Recuperação | Backup cifrado, 6 contagens, avatar byte a byte, API em schema restaurado, autenticação/revogação | Restaurar cópia de staging isolada, validar RPO/RTO e exclusões posteriores |
| HL-53 | Rollback | Imagem de staging parametrizada, ensaio opcional com build anterior em schema descartável | Repetir com digest de imagem anterior em staging, sem reverter migrations automaticamente |
| HL-54 | Compatibilidade | Snapshot OpenAPI atual, gate contra commit 650fbbf para 78 paths/63 schemas, testes de mudanças incompatíveis | Instalar APK anterior e atual e testar contra candidato à API |

## Execução local reproduzível

Backend (PowerShell, Node e MySQL 8 instalados):

```powershell
npm run build
npm test -- --runInBand
npm run test:e2e -- --runInBand
node --test scripts/test-hl47-probe.cjs scripts/test-api-compatibility.cjs
node scripts/api-compatibility.cjs
node scripts/verify-reading-ranking-local.cjs
node scripts/verify-club-leader-local.cjs
$env:READING_GOALS_REGRESSION='true'
node scripts/run-fs44-fs45-local.cjs
Remove-Item Env:READING_GOALS_REGRESSION
$env:HL_LOAD='true'
node scripts/run-fs44-fs45-local.cjs
Remove-Item Env:HL_LOAD
```

`HL_LOAD` desliga o feed público na instância isolada e troca sua rota pela de ranking. Os dados do relatório são sintéticos; não extrapolar para SLA. O script de carga valida o schema descartável e endereço loopback; não alterar essa restrição.

Mobile: `npm run typecheck`, `npm test`, `npm run lint`, `npm run export:android`. Roteiros `.maestro/` existentes exigem duas contas descartáveis, APK preview instalado e dispositivo conectado. O arquivo `MVP_HOMOLOGACAO.md` complementa o roteiro. Não cadastrar dados pessoais em QA.

## Operação futura (somente após aprovação)

- **HL46:** a captura de render não é um coletor de crashes nativos, ANR ou falhas assíncronas. A chave local `lethe:diagnostics:render:v1` contém só tipo, contador limitado e hora arredondada; não envia conteúdo a terceiros. Configurar uma solução de crash nativo depois de avaliar privacidade e dependências Expo. Testar com erro artificial e verificar que não há conteúdo pessoal no evento.
- **HL47:** no monitor externo, configurar `LETHE_PROBE_API_URL=https://<staging>/api` e agendar `node scripts/hl47-probe.cjs` a cada minuto. Código de saída 1 indica falha. Configurar notificação do monitor após três falhas consecutivas e recuperação após dois sucessos; não rodar só no próprio host da API. Saída apenas de status, saúde e duração, sem corpo/URL.
- **HL48/49:** `OPERATIONS_MONITOR_ENABLED=true` no staging autorizado; `OPERATIONS_WEBHOOK_URL` HTTPS e `OPERATIONS_WEBHOOK_SECRET` exclusivo de ao menos 32 caracteres. Ajustar `OPERATIONS_RSS_LIMIT_MB` conforme limite do container (512 MB é configuração inicial). Dados de recursos são locais ao processo, complementar com monitoramento do host. Alertas existentes têm deduplicação por 15 minutos; verificar webhook real e rodar teste de falha em QA. Não usar dados reais, não forçar sobrecarga da produção.
- **HL52:** manter backup/restore isolados conforme `LETHE_HL01_HL20.md`; confirmar logs, contagens e consultas autenticadas. RPO/RTO externos ainda não medidos.
- **HL53:** antes de uma release, registrar commit, digest da imagem atual, configuração sem segredos e versão das migrations; testar a imagem anterior com schema do candidato usando cópia de staging. Só se compatível, no host autorizado, definir `LETHE_API_IMAGE` para a imagem anterior com digest, e executar `docker compose --env-file /secure/staging.env -f ops/compose.staging.yaml up -d --no-build --no-deps api`. Verificar health/readiness e fluxos mínimos, registrar tempo e manter backup. Não executar `migration:revert` automaticamente, nem sobrescrever banco real; mudanças destrutivas exigem plano de recuperação aprovado. O ensaio local aceita `HL_ROLLBACK_DIST` apontando para a pasta `dist` compilada do commit anterior (mesmo lockfile) e troca apenas o processo de API criado pelo próprio runner, com schema restaurado descartável.
- **HL54:** CI compara o documento atual com o commit-base fixado (checkout de histórico completo). Alterações destrutivas exigem revisão de versão; atualização do snapshot por si só não remove gate. O comparador é conservador e não garante semântica de todos os campos; integração no APK anterior continua necessária.

Nenhuma dessas instruções executa deploy externo nesta rodada; o aceite final depende das evidências de homologação.

## Evidências observadas em 23/12/2026

- Mobile: 119 testes aprovados, typecheck e export Android aprovados; lint inicial com 65 avisos e nenhum erro. Não havia dispositivo/emulador conectado nem Maestro no PATH. Nenhum APK assinado foi produzido nesta rodada.
- Backend: 24 suítes / 120 testes unitários e 4 suítes / 29 testes E2E na execução integral. Testes adicionais de transporte push (2 casos) aprovados. Gate v1: 78 paths e 63 schemas mantidos, quatro casos de testes CLI para compatibilidade e probe aprovados.
- Integrações MySQL 8.0.42 descartável: ranking/perfis/autenticação, liderança/clubes/reuniões e metas passaram. Nova restauração testou indisponibilidade do processo, API pronta no schema restaurado, sessão válida e sessão revogada ainda negada. Duração do último backup + restore + restart + leituras autenticadas: **9.783 ms**. Rollback do processo para o build compilado do commit 650fbbf: **7.147 ms**, com os mesmos testes de sessão e perfil. São tempos de ensaios locais, não SLA nem RTO de produção.
- Carga: 20 concorrentes, 240 requisições totais, 0 erros, sem novos row lock waits na amostra. P95: `/books/page` 169,24 ms, `/books/stats` 82,54 ms, `/clubs/page` 120,19 ms, `/gamification/reading-ranking` 128,60 ms. Veja `HL50-local-measurement.json` para fixture, percentis e throughput.
- Não houve teste push/e-mail real, crash nativo, leitor de tela, rede física, monitor externo, host/container real ou APK anterior. Nenhum deploy, push de Git ou merge foi realizado nesta fase.
