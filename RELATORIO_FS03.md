# FS-03 — Imutabilidade e autorização de vínculos

Data: 19/12/2026. Prioridade P0. Situação: implementada e validada localmente, inclusive no MySQL descartável; publicação da branch e execução do CI remoto ainda não verificadas.

## Reprodução

A suíte HTTP FS-03 com JWT real e repositórios em memória reproduziu 14 falhas de 18 casos antes da correção. Quatro controles positivos/negativos já funcionavam. Sessões e resenhas aceitavam bookId por PATCH; insights aceitavam sessionId incompatível na criação e campos de vínculo no PATCH.

## Correção

- DTOs de PATCH agora selecionam explicitamente os campos editáveis. A validação global rejeita propriedades de vínculo e demais propriedades fora do contrato.
- SessionsService e ReviewsService rejeitam bookId inclusive em chamadas diretas e persistem apenas campos permitidos.
- InsightsService verifica a propriedade do livro e consulta a sessão por id e bookId. Sessão de outro livro (mesmo proprietário ou outro usuário) e sessão inexistente produzem 404 sem revelar sua existência.
- A criação de insight sem sessão continua possível. PATCH de insight rejeita bookId/sessionId; a edição de conteúdo e página preserva os vínculos.
- O módulo de insights registra o repositório Session. Não houve alteração do schema, endpoints legítimos, segredos ou dados reais.

## Evidências

| Validação | Resultado |
| --- | --- |
| Testes unitários existentes | 16/16 |
| Testes HTTP existentes (FS-01/02) | 7/7 |
| Testes HTTP FS-03 | 19/19 (inclui teste de chamada direta aos serviços) |
| Total Jest | 42/42 |
| Typecheck, ESLint, Nest build | saída 0 em instalação oficial do lockfile |
| Smoke HTTP com MySQL 8.0.42 local | 26 requisições indevidas rejeitadas; snapshot persistido inalterado; atualizações válidas confirmadas |
| Migrations no banco descartável | 9 aplicadas |
| Vínculos incompatíveis na consulta SQL final | 0 |
| Processos e dados da instância temporária | encerrados; diretório de dados removido |

O script scripts/fs03-contract.cjs foi integrado ao smoke do CI existente e executado contra uma instância MySQL isolada, usando datadir novo, portas locais temporárias e credenciais geradas exclusivamente para teste. O serviço MySQL original não foi acessado. As duas contas foram sintéticas. O código-fonte foi testado em cópia com dependências oficiais, sem alterar o lockfile.

## Limites e acompanhamento

- Os resultados não comprovam que o banco de produção está livre de registros históricos adulterados. Um diagnóstico somente leitura, realizado sobre cópia autorizada do banco, pode contar insights cuja sessão esteja ausente ou seja de outro livro:

  `SELECT COUNT(*) FROM insights i LEFT JOIN reading_sessions s ON s.id = i.session_id WHERE i.session_id IS NOT NULL AND (s.id IS NULL OR i.book_id <> s.book_id);`

- Sessões/resenhas historicamente transferidas não podem ser corrigidas com confiança sem histórico/auditoria. Não executar alterações automáticas em dados existentes.
- O CASCADE de exclusão de sessão e a atomicidade do progresso não foram alterados (FS-11 e FS-06).
- As pendências de auditoria de dependências da FS-01 e homologação mobile da FS-02 não foram corrigidas nesta tarefa.
- Branch: fix/fs-03-ownership, baseada na branch local de contrato da FS-02. O CI remoto ainda precisa ser executado após publicação.
