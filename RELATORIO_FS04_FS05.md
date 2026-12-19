# FS-04 e FS-05 — Privacidade e autorização em clubes

Data: 19/12/2026. Prioridade P0. Status: implementadas e validadas no backend local; branch ainda não publicada.

## Reprodução anterior à correção

No backend FS-03 compilado e em MySQL 8.0.42 descartável, foram reproduzidos seis defeitos: insight privado e resenha no feed de terceiros, estante de terceiro no perfil de gamificação, consulta e conclusão de meta por não membro, e email de usuário exposto em detalhes de clube.

## FS-04: política e contrato

- A migration PrivacyDefaults2026081200010 adiciona insights.is_public, reviews.is_public e users.public_profile com default falso. Registros novos e históricos ficam privados; não presumimos consentimento anterior.
- PATCH /api/insights/:id/visibility e PATCH /api/reviews/:id/visibility aceitam somente {"isPublic": true} ou {"isPublic": false}; exigem JWT e propriedade. Campos extras/valores não booleanos são rejeitados. O payload comum de criação/edição não pode publicar conteúdo implicitamente.
- A edição de um insight/resenha, inclusive o upsert de resenha, volta a torná-lo privado e exige nova publicação explícita. A publicação compartilha conteúdo, nome e metadados básicos do livro, sem email ou credenciais.
- Feed e destaques consideram somente publicações explicitamente autorizadas. topBooks.publicPostsCount representa quantidade de posts no feed atual (máximo 50); substitui readsCount, que inferia atividade de leitura privada.
- PATCH /api/users/me/privacy aceita somente {"publicProfile": true} ou {"publicProfile": false}. Perfil de gamificação público é opt-in; quando privado devolve 404. Quando público, devolve somente id/nome, XP e categoria. Nunca devolve estante, sessões, missões detalhadas ou email. Ranking inclui apenas perfis que optaram por aparecer. Perfil próprio continua disponível em GET /api/gamification/profile.
- Respostas de clubes, mensagens e progresso foram projetadas por allowlist, sem devolver a entidade User completa. Identidade de membro, quando disponível, contém somente id e nome. Diretório público tem dados de descoberta e contagem de membros; não inclui lista de pessoas, links de reunião, metas, progresso ou convite. Convite privado é retornado somente ao líder atual.
- Feed, ranking, perfil público e leituras de clube sensíveis usam Cache-Control: no-store.

## FS-05: política e contrato

- ClubMemberGuard protege detalhes do clube, progresso, mensagens e consulta/conclusão de metas. A verificação de associação também existe no serviço, incluindo chamadas diretas.
- Regra vale para conteúdo interno de clubes públicos e privados. Usuário externo ou removido recebe 404; membro que tenta operação de líder recebe 403; ausência de JWT recebe 401 na API.
- Metas são consultadas e alteradas somente por clube + id da meta. O solicitante autenticado é o único usuário cuja marcação pode ser alternada.
- Criação de livro, reunião, meta, atualização de clube, autorização de leitura e remoção de membro exigem papel LEADER no guard e no serviço. Identificador ausente/inválido é rejeitado antes de consulta ao repositório.
- Lista de conclusões e progresso exibidos contêm somente membros atuais, sem apagar silenciosamente histórico.
- A operação de conclusão mantém o contrato toggle; idempotência e concorrência pertencem à FS-25. Ciclo de convites, expiração, transições de visibilidade e criação atômica permanecem na FS-15.

## Evidências finais

| Verificação | Resultado |
| --- | --- |
| Typecheck, lint e Nest build | saída 0, dependências oficiais do lockfile |
| Unitários | 29/29 (13 novos) |
| HTTP E2E existentes | 26/26 |
| Total Jest | 55/55 |
| Smoke FS-04/05, MySQL 8.0.42 | 79 requisições verificadas |
| Upgrade com conta, livro, insight e resenha preexistentes | 9 -> 10 migrations, dados mantidos, conteúdo e perfil não publicados |
| Schema novo do zero | 10 migrations |
| Regressão FS-03 em schema novo | 26 requisições indevidas rejeitadas; estado preservado |
| Vínculo insight/sessão inconsistente no banco de teste | 0 |
| Banco de produção | não acessado nem modificado |

Todos os bancos usados foram instâncias independentes criadas em diretórios novos, com loopback, portas e credenciais temporárias, contas sintéticas e sem tokens push reais. Processos encerrados e dados descartáveis removidos; logs retidos localmente. O smoke do CI executa as tarefas anteriores e FS-04/05 em inicializações separadas.

## Limites e cuidados de entrega

- O backend mobile da branch main não possui interface de feed/clubes. Os controles de consentimento foram implementados na API; a interface de publicação e escolha de perfil ficará para a integração social FS-24. Nenhuma publicação foi realizada em dados reais.
- A alteração do contrato topBooks e a redução de dados públicos de perfil/clube precisam ser respeitadas pelos clientes futuros. Não divulgar dados omitidos via outras rotas.
- A migration é aditiva; não voltar ao servidor antigo inseguro sem bloquear previamente o feed/perfis públicos. Não aplicar migration diretamente em produção sem backup e janela de mudança (FS-28).
- Não foram corrigidos os problemas de notificações, consistência concorrente de metas, ciclo de convites ou sincronização de XP (FS-15/16/17/18/25).
- A auditoria de dependências FS-01 e a homologação mobile FS-02 permanecem pendentes. CI remoto ainda não executado para esta branch.
