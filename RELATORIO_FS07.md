# FS-07 — Validação de datas, limites e métricas

- Data de leitura é uma data civil AAAA-MM-DD, armazenada e devolvida como DATE/string, sem truncar timestamps. Datas inexistentes são rejeitadas; não se impõe o fuso do servidor à data local do leitor. Não há bloqueio adicional de datas futuras no backend; a ofensiva exclui datas futuras.
- Páginas são numeradas a partir de 1; intervalo inclusivo (10–10 = uma página). Inteiros dentro da faixa do MySQL INT, fim >= início, fim <= total e duração opcional não negativa. Total positivo obrigatório inclusive na rota external; progresso manual entre zero e total.
- GET /books e GET /books/:id agora incluem readingMetrics: position (posição máxima da FS-06), pagesRead (soma de intervalos inclusive releituras), uniquePagesRead (união), unreadPages (total menos únicas). Posição manual não inventa páginas lidas. Status de finalização permanece determinado pela posição.
- Dados legados não foram regravados: startPage=0 é interpretado como 1 no cálculo e normalizado ao editar uma sessão antiga; intervalos legados são limitados ao livro. Não é possível recuperar a data civil original de uma sessão antiga cujo UTC já tenha deslocado o dia.
- Gamificação: XP por sessão continua inclusive; estatística totalPagesRead e missão pages passam a usar volume efetivamente registrado, com métricas únicas e posição também retornadas. Eventos históricos de XP não foram recalculados (FS-16).
- Validação: typecheck, build, ESLint, 40 unitários e 26 HTTP aprovados. MySQL 8.0.42 descartável com 11 migrations: regressão FS-06 e contrato FS-07 aprovados, inclusive rejeições HTTP, ano bissexto, uma página, lacunas, sobreposições, releitura e API de gamificação.
- scripts/fs07-contract.cjs integrado ao smoke CI --atomic-sessions; nenhum pacote ou migração adicional.
- Alteração de contrato: clientes que enviavam timestamp ou total externo zero precisam ser atualizados junto do backend. Banco real não alterado.
