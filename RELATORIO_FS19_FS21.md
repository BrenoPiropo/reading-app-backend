# FS-19 a FS-21 — Backend (19/12/2026)

FS-20: ordenação explícita das consultas e projeções de sessões por readAt DESC, id DESC; insights por createdAt DESC, id DESC. A mesma regra vale para relações de livros e endpoints dedicados. Não foram alterados banco, contratos de escrita ou política de preservação SET NULL.

Validação: TypeScript, ESLint, compilação NestJS, 75 unitários e 26 HTTP aprovados. Contrato MySQL 8.0.42 em instância descartável: 15 migrations, criação fora de ordem, desempate, ordenação nas três leituras, associação correta e preservação de anotações após exclusão da sessão. CI inclui o novo smoke --history-order.

FS-19 e FS-21 concentram-se no mobile. Consulte RELATORIO_FS19_FS21.md no repositório mobile para detalhes, testes e aceite manual pendente.
