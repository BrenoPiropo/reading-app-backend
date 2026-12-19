# FS-06 — Sessões e progresso atômicos

## Contrato
- Criar, editar e excluir sessões usam uma única transação MySQL/TypeORM (READ COMMITTED) e bloqueio exclusivo na linha do livro do proprietário.
- Após qualquer mutação, o progresso do livro é a maior página final das sessões restantes. Excluir a última zera o progresso. Uma leitura retroativa não diminui a maior página.
- Status: concluído quando a maior página alcança o total; na fila quando zero; pausado preservado enquanto parcial; lendo nos demais casos.
- Livros sem sessões mantêm progresso manual legado até a primeira sessão. PATCH de livros com sessões rejeita alterar currentPage para um valor conflitante e rejeita reduzir totalPages abaixo do progresso.
- A migração 2026081200011 recalcula livros que já têm sessões, sem modificar as próprias sessões. O rollback de schema remove a tabela de idempotência, mas não restaura indicadores incorretos.
- POST /api/sessions aceita Idempotency-Key (1 a 80 caracteres ASCII alfanuméricos, hífen e underscore). Escopo: livro autorizado + chave. Repetir a mesma operação retorna a sessão existente; reutilizar a chave com payload diferente ou depois de excluir a sessão retorna 409. Sem chave, o cliente legado continua funcional; não há deduplicação automática.
- GET /api/sessions/streak retorna datas distintas das sessões do usuário autenticado. Não usa dados locais.
- O mobile usa o mesmo snapshot de /books para os indicadores e o widget; não grava ofensiva antes do POST. Retentativas com os mesmos dados reaproveitam a chave enquanto a tela permanece aberta.

## Validação
- Backend: typecheck, build, 29 testes unitários e 26 testes HTTP aprovados.
- MySQL 8.0.42 descartável: 11 migrações aplicadas, concorrência, repetição de chave, conflito, isolamento, edição/exclusão, falha forçada de UPDATE de livro (rollback de criação/edição/exclusão), tentativa após falha e recálculo de progresso e dias persistidos aprovados.
- Teste de integração: scripts/fs06-contract.cjs chamado pelo smoke de CI com --atomic-sessions. O gatilho existe apenas no banco de teste descartável; binlog trust habilitado apenas ali.
- Mobile: 4 testes FS-02 e 3 FS-06 aprovados usando Node e mocks; instalação Expo, typecheck completo e emulador ainda não validados.

## Limites
- Data civil/fuso horário (FS-07), efeitos em XP (FS-16), recuperação offline/persistência da chave após reinício (FS-26) são separados.
- A migração altera indicadores existentes; fazer backup antes da implantação. Não foi executada contra a base real do usuário.
- Nenhuma dependência adicional.
