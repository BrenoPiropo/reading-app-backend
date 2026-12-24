# Fechamento técnico do backlog — 20/12/2026
Escopo autorizado pelo responsável: MVP de leitura, sem social público até moderação homologada. Preparação de código e testes locais; nenhuma publicação, APK/AAB assinado, deploy, infraestrutura ou envio à loja foi autorizado nesta etapa. Não chamar a versão de homologada.

## Evidências da sessão
- Backend: NestJS 11.1.29, MySQL 8.0.42. TypeScript e build aprovados no próprio projeto após recompor TypeORM 0.3.31 dos pacotes locais de mesma versão; 92 testes unitários aprovados e 29 testes HTTP/E2E aprovados também no próprio projeto após reparar os shims locais do npm. Teste de criptografia adicional aprovado. Não equivale a npm ci. 
- Mobile: typecheck aprovado e 61 testes aprovados, incluindo contraste, catálogo, contratos EAS e evento de confirmação de fila. Bundle Android foi exportado para validação de compilação, sem assinatura e com URL fictícia, não distribuível.
- MySQL descartável: FS06 e FS07 passaram integralmente em America/Sao_Paulo e UTC, incluindo data civil, edição, exclusão, transações, idempotência e métricas. API rejeitou feed/ranking/clubes e publicação quando social desligado; criação de registros privados e XP mantidos.
- Backup: dump criptografado AES-256-GCM, autenticação e restore em schema descartável distinto; comparadas contagens em users, books, reading_sessions, insights, reviews e migrations. Teste negativo de adulteração passou. Nenhum banco real testado.
- ADB não listou dispositivo; Maestro não instalado. DNS de github.com e registry.npmjs.org indisponível. npm ci offline sem cache completo para ambos; npm audit não retornou relatório. Não alegar CI remota, vulnerabilidades inexistentes ou instalação limpa.
- Evidência de carga anterior FS45: 240/240 HTTP 200, p95 local <=500 ms. Não repetir comparação como homologação de servidor.
- O launcher local foi corrigido para não apagar node_modules via npm ci a cada execução. Compila backend atual, utiliza dependências do próprio projeto e mantém social desligado. Não executado nesta sessão.

## Matriz de pendências FS-31 a FS-63
| Tarefa | Preparação técnica / evidência | Aceite restante |
|---|---|---|
| FS-31 | Diff revisado; remotos configurados; histórico de nomes de .env e chaves só mostra exemplos rastreados | Conexão GitHub DNS, revisão integral de segredos, commits/PRs e CI remota |
| FS-32 | Tipo/build backend local, dependências restauradas, frontend tests; scripts 17 migrations corrigidos | npm ci limpo nos dois projetos; registry e CI |
| FS-33 | Roteiros e export bundle | APK preview assinado, teste Android em dois perfis |
| FS-34 | Runbook HTTPS, probes, env separado | Infra de homologação e TLS reais; adiado por escopo |
| FS-35 | Audit tentado; verificação limitada de nomes de arquivo no histórico | npm audit online e revisão de CVEs/segredos |
| FS-36 | Novas regressões, 92+29+61 e criptografia | Meta original de cobertura 65% linhas / 60% branches não comprovada; ampliar cobertura e rodar todos grupos MySQL |
| FS-37 | Recuperação e verificação implementadas anteriormente | Gateway de e-mail e entrega real |
| FS-38 | Refresh token e múltiplas sessões implementados | Reteste em APK real e CI |
| FS-39 | Fila protegida, idempotência, backoff | Modo avião/kill/restart e falhas reais |
| FS-40 | Cache e fila SecureStore, isolamento | Teste Android real e limpeza após falhas |
| FS-41 | Transferência, exclusão e expurgo auth existentes | Canal de suporte; aprovação retenção, replay de exclusões após restore |
| FS-42 | Adaptador e contratos preparados | Push não ativo, Expo/FCM e dispositivo; opcional somente após decisão formal |
| FS-43 | Métricas e webhook de alertas preparados | Entrega e painel externos |
| FS-44 | Funcionalidade social implementada anteriormente, agora excluída do MVP | Moderação e homologação se reativar |
| FS-45 | Carga sintética anterior aprovada | Medição remota, testes de escrita e sustentação |
| FS-46 | strictNullChecks + build aprovado | Validar CI remota |
| FS-47 | Refatoração do módulo clubes e componentes | Refatoração de demais telas grandes conforme demanda |
| FS-48 | OpenAPI e testes de contrato | CI remota e schemas secundários mais detalhados |
| FS-49 | Maestro auth/core/isolamento, runner e matriz manual | Executar em APK com fixtures e evidências; offline manual |
| FS-50 | Tokens contraste 4,5:1, alvos 48dp, labels, scroll e responsividade estática | TalkBack, fontes 100/130/200%, teclado e telas reais |
| FS-51 | Perfis EAS, arquivos env e validações contra mistura de bancos e HTTP | URLs, segredos e bancos reais separados; nenhum provisionamento |
| FS-52 | Backup autenticado, timer systemd de exemplo, restore e contagens aprovados; plano de rollback | Agendamento real, cópia externa, replay de exclusões, RPO/RTO e rollback ensaiado |
| FS-53 | Aviso técnico in-app, exportação e exclusão; documento atualizado | Aprovação de política definitiva e suporte público, retenção validada |
| FS-54 | EAS preview/production e validações de segurança | Vinculação e assinatura reais; não gerar release agora |
| FS-55 | Checklist de distribuição fechada | AAB, Play Console e participantes, adiado explicitamente |
| FS-56 | DATE como string e UPDATE explícito; MySQL UTC/SP aprovado | Reteste visual em Android; critério técnico local cumprido |
| FS-57 | Sugestões sem IDs fabricados; validação de obra e testes mock | Catálogo externo real (Hobbit, 1984 e outras sugestões) |
| FS-58 | URL, candidatos, fallback, timeout 12s por fonte, cache e testes | Teste real de imagem/rede no Android |
| FS-59 | Evento de confirmação verdadeira, invalidação de estante, detalhes, sessão, insight e XP; regressão de fila | Rede lenta e recuperação no Android |
| FS-60 | Tema/splash escuros, transições, acentos, ícones e controles de toque corrigidos nos fluxos revisados | Teste visual real, demais textos e truncamentos |
| FS-61 | Script de métrica ADB e matriz de estabilidade | Dispositivo físico+emulador, dados de cold start, crash/ANR e meminfo |
| FS-62 | Escopo de leitura aprovado; guard API, UI protegida e contrato HTTP aprovado | Teste APK/deep links; sem social aberto até moderar |
| FS-63 | Matriz e critérios de aceite registrados | NO-GO para distribuição por decisão do responsável e gates em aberto; não confundir código preparado com homologação |

## Como retomar
1. Iniciar_ReadingApp.cmd em desenvolvimento, abrir emulador, sem produção.
2. Quando houver rede: npm ci, lint, typecheck, testes, build/export nos dois projetos. Revisão de segredos e CI; npm audit.
3. Validar FS-49/50/56/57/58/59/60/61 em Android com contas descartáveis. Roteiros docs/MVP_OPERACAO.md (API) e MVP_HOMOLOGACAO.md (mobile).
4. Somente quando o responsável decidir homologar/distribuir: configurar staging, e-mail, suporte e monitoramento; gerar APK preview e AAB após QA. Registrar aceite. Não há alteração externa nesta etapa.

