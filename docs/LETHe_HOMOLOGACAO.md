# Lethe — checklist de homologação LT-01 a LT-24

Não publicar nem habilitar ambientes externos até a aprovação do responsável. A infraestrutura, contas e assinaturas ainda não foram fornecidas.

## P0 — portões de lançamento

1. **LT-01**: provisionar banco MySQL separado `readingapp_staging`, usuário de aplicação de menor privilégio, segredos no cofre e HTTPS com certificado válido. Copiar `.env.staging.example` para variáveis privadas do host; nunca versionar valores reais. Para banco remoto, informar `DB_TLS_CA` com caminho para CA confiável. Verificar `npm run migration:run` e health/readiness antes de apontar o preview para a URL HTTPS. Confirmar limites de payload e rate limit no proxy, CORS e acesso ao banco exclusivamente pela rede privada.
2. **LT-02**: clubes fechados por padrão em builds de distribuição. Após LT-04 verificado e equipe de moderação operacional, ativar simultaneamente `SOCIAL_ENABLED=true` e `CLUBS_MODERATION_READY=true` no servidor de homologação e `EXPO_PUBLIC_SOCIAL_ENABLED=true` + `EXPO_PUBLIC_CLUBS_MODERATION_READY=true` no perfil EAS preview. Feed permanece desativado; não habilitar COMMUNITY_ENABLED. Manter produção desativada.
3. **LT-03**: ranking computa páginas únicas por livro, máximo de 500/dia global e livros até 10 mil páginas; semanas começam segunda, datas UTC. Dados são autodeclarados: não constitui comprovação de leitura. Conferir duplicatas, edições de sessões, opt-out, bloqueio e importação histórica. Após migration 22, aguardar reconciliação dos perfis antes de comparar rankings.
4. **LT-04**: operador autenticado no host, sem endpoint administrativo público. Usar variáveis DB_* e APP_ENV, conexão TLS conforme DB_TLS_CA. `node scripts/moderate-readers.cjs list` lista denúncias abertas para revisão restrita; `node scripts/moderate-readers.cjs resolve <uuid> dismiss|hide-message|suspend-reader --apply` registra decisão. Definir responsável, prazo de análise, recurso e registro restrito das decisões; não ativar clubes até homologação com dois leitores e todos os casos de denúncia, ocultação e bloqueio. Suspensão não equivale a expulsão de todos os clubes; líderes ainda podem gerenciar membros. Não compartilhar exportações de denúncias.
5. **LT-05**: configurar provedor de e-mail conforme FS36_FS43_RUNBOOK, remetente verificado e URL HTTPS de recuperação. Testar verificação, recuperação, expiração, reuso (negado) e falha de entrega em duas contas reais de QA, sem divulgar tokens nos logs.
6. **LT-06**: conferir política DATA_POLICY e telas de privacidade com o responsável; cadastrar canal real de suporte e política de moderação, exclusão, retenção e recurso. Revisar requisitos legais específicos da operação antes de disponibilizar publicamente.
7. **LT-07**: provisionar armazenamento privado cifrado com retenção, backup automático e alerta. Usar `scripts/backup-release.cjs` conforme RELEASE.md; restaurar em banco **isolado**, comparar contagens e testar login, foto, livros e metas. Registrar RPO/RTO efetivos.
8. **LT-08**: revisar diff, segredos e testes; commit/push nas branches atuais, sem merge em master nem deploy.
9. **LT-09**: conta Expo/EAS e credencial Android; executar preview apenas depois do endpoint HTTPS. `npx eas build --platform android --profile preview` (quando autorizado); instalar APK assinado e executar roteiro abaixo. AAB somente com aprovação; não executar submit.

## P1 — validação e confiabilidade

- LT-10/11: npm run lint, typecheck, test, test:cov e test:e2e. Cobertura de linhas e ramos deve ser medida sem excluir arquivos para inflar a métrica. Priorizar serviços de autenticação, usuários, sessões e clubes.
- LT-12/13: roteiro mobile: registrar duas contas; adicionar livro em português; registrar páginas; editar e excluir sessão; conferir metas diária/semanal/mensal, reiniciar app; escolher foto, negar permissão, cancelar, salvar, remover, abrir perfil de outro leitor; validar avatar e privacidade depois de relogar.
- LT-14: testar PATCH /users/me/profile-settings inválido e válido, verificando que foto, bio e consentimento são transacionais.
- LT-15: utilizar scripts/fs45-load.cjs no ambiente isolado; registrar latência p50/p95, taxa de erro, throughput e recursos do host; nunca contra produção ou banco real sem autorização.
- LT-16: habilitar monitor operacional apenas no staging; configurar destino real de alerta, enviar evento de teste, verificar tempo de resposta e ausência de dados pessoais nos logs.
- LT-17: repetir fluxo de registro em modo avião, reconectar, verificar sincronização sem duplicação e reiniciar app. Não declarar homologado sem teste físico.
- LT-18: executar `npm audit --omit=dev` online em ambos, corrigir atualizações compatíveis, repetir testes. Não usar --force sem revisar breaking changes. Vulnerabilidades altas/críticas não tratadas bloqueiam distribuição.

## P2 — produto

- LT-19: validar onboarding por conta, botão Agora não e persistência após reinício.
- LT-20: validar capas nas telas com título estrangeiro, português, imagem indisponível e rede instável.
- LT-21: validar ranking geral, semanal e mensal, virada de período e empates.
- LT-22: habilitar worker e push somente em ambiente homologado; verificar lembrete diário de meta incompleta das 18 às 20h locais e reunião 5 min antes. Testar preferências e cancelamento; sem conta Expo/push não há teste de entrega real.
- LT-23: priorizar decomposição dos grandes serviços, preservando contratos e testes; já existe módulo isolado de política do ranking.
- LT-24: usar conta Apple, build de teste iOS e aparelho real/simulador em macOS; verificar permissões, teclado, modo escuro, fontes ampliadas, reconexão, splash e fluxos do LT-12. Sem publicação na App Store.

## Comandos locais (PowerShell, a partir da pasta de cada repositório)

```powershell
# Backend:
npm run build
npm run test:cov -- --runInBand
npm run test:e2e -- --runInBand
node scripts/verify-reading-ranking-local.cjs
# Mobile:
npm run typecheck
npm run lint
npm test
npx expo export --platform android
```

O script de integração cria e encerra seu próprio MySQL temporário. Não executar migration no banco de uso cotidiano antes de backup e revisão do destino. O checklist acima não é evidência de homologação concluída.
