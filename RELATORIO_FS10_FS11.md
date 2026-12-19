# FS-10 e FS-11 — Anotações, resenhas e preservação de dados

## FS-10
- Insights: conteúdo obrigatório após trim, 3 a 10.000 caracteres Unicode; página opcional, inteira entre 1 e o total do livro; null limpa a referência. Aliases legados quote/pageNumber são aceitos, mas conflitos são rejeitados. bookId/sessionId imutáveis na edição; a sessão opcional deve pertencer ao mesmo livro. Não restringe a página ao intervalo da sessão, somente ao livro.
- Resenhas: nota inteira de 1 a 5 e conteúdo de 10 a 10.000 caracteres. POST /reviews é upsert completo (nota e texto obrigatórios, uma resenha por livro); PATCH /reviews/:id é parcial e preserva identidade, data e campos omitidos. POST/PATCH que editam o conteúdo retornam à visibilidade privada, conforme FS-04.
- Escritas de insights e resenhas usam transação READ COMMITTED e bloqueio da linha do livro, com releitura para impedir restauração involuntária de vínculos após exclusão de sessão. Upserts simultâneos não duplicam resenha; a última escrita válida prevalece. Ao reduzir total do livro, rejeita se alguma anotação tem página superior ao novo total. Dados legados inválidos não são apagados; devem ser corrigidos ao editar.
- Mobile: formulário de resenha consulta livro autenticado e preenche nota/texto existentes; envia PATCH para edição e POST para nova resenha; insights validam página e texto, editam ambos e permitem excluir com confirmação, inclusive quando há uma única anotação. A ação geral cria anotação independente; botão Anotar na sessão cria associação explícita.

## FS-11
- Migration 2026081200013-PreserveInsightsOnSessionDeletion substitui FK_insights_session por FK_insights_session_set_null ON DELETE SET NULL, em um ALTER TABLE; book_id continua ON DELETE CASCADE. MySQL exige nome novo ao trocar a constraint no mesmo ALTER.
- Apagar sessão: nota mantém ID, conteúdo, página, livro, data e visibilidade; apenas sessionId fica null. A FS-06 recalcula progresso dentro da transação. Apagar livro: sessões, notas (vinculadas e independentes) e resenha são removidas em cascata; exclusão explícita de nota/resenha também é definitiva.
- Mobile confirma cada operação destrutiva, informa preservação ao excluir sessão e perda total ao excluir livro. Não houve tentativa de recuperar notas removidas anteriormente nem reconciliação de XP histórico (FS-16).
- Backup antes da migration em dados reais. A reversão de schema volta à antiga regra destrutiva; anotações já desvinculadas não recuperam vínculo automaticamente. Migration testada na cadeia padrão, não em schema divergente de produção.

## Validação
- Backend: typecheck, build, ESLint aprovados; 64 unitários (17 novos) e 26 HTTP aprovados; regras novas retestadas após ajuste final.
- MySQL 8.0.42 descartável: 13 migrations, FS10/11 (inválidos, aliases, edição/exclusão de nota única, upsert concorrente, PATCH, isolamento, proteção contra redução de páginas, SET NULL e cascade) aprovado. Regressões FS03 (26 pedidos rejeitados), FS04/05 (79 requisições verificadas) aprovadas.
- CI recebeu --reading-notes; scripts/fs10-fs11-contract.cjs.
- Mobile: 24 testes de serviços com mocks, 5 novos; sintaxe/transpilação de 5 TS/TSX sem diagnóstico. Expo conforme lockfile, typecheck mobile completo e emulador/dispositivo ainda pendentes.
- Nenhuma dependência adicional; não houve push nem execução contra banco real.
