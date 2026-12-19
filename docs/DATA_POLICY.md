# Politica de dados e operacao — proposta tecnica (FS-30)

## Dados e finalidade
- Conta: nome, e-mail, hash de senha (nunca retornado), preferências; autenticar e gerir conta.
- Estante, sessoes, notas, resenhas e XP: manter historico e progresso. Notas/resenhas privadas por padrao; publicar requer escolha explicita e edicao volta a privado. Perfis publicos sao opt-in.
- Clubes: membros autorizados acessam mensagens/metas; convite privado restrito ao lider. Feed publica apenas conteudo expressamente autorizado.
- Push: token de instalacao e preferencias, desativacao quando sair; nao apresentar conteudo privado na notificacao.
- Fila offline: dados pendentes no armazenamento do app, separados por conta/ambiente, nao criptografados adicionalmente. Excluir manualmente registros locais nao confirmados; desinstalacao/limpeza do app remove a fila e pode perder dados nao sincronizados. Nao usar dispositivos compartilhados para notas sensiveis.

## Direitos e controles tecnicos
- GET /api/users/me/export, com Bearer, retorna perfil, livros, sessoes, insights, resenhas, participacoes, mensagens/progresso proprios, eventos XP e missoes. Nao retorna hashes, tokens, credenciais, chaves de instalacao, dados de outros usuarios nem conteudo de outros membros.
- DELETE /api/users/:id, apenas mesma conta, corpo {currentPassword}, requer senha atual; FK cascades removem dados proprios do banco ativo. Lider de clube recebe 409 ate resolver lideranca com suporte; nao apagar conteudo dos demais por efeito colateral. Tela de privacidade permite compartilhamento voluntario do JSON e exclusao com confirmacao e senha. Fluxo de transferencia/atendimento deve ser definido antes da distribuicao; testar UI nativa e exportacoes grandes.
- O dispositivo ativo tenta limpar a fila apos exclusao confirmada. Sem exclusao remota dos dados locais em dispositivo desconectado. Backups podem reter dados temporariamente; prever registro restrito de exclusoes e reaplicacao apos restore, sem armazenar conteudo eliminado.
- Retencao proposta: conta e conteudo enquanto ativos; logs tecnicos 30 dias, backups 30 dias, fila offline ate confirmar/descartar, jobs finalizados 30 dias. Requisitos de retencao, base de tratamento, canal de solicitacoes e rotinas de expurgo devem ser aprovados pelo responsavel e implementados antes do release. Isto nao e uma declaracao de conformidade juridica.

## Observabilidade
- /api/health (liveness), /api/ready (DB SELECT 1 com timeout, 503 se indisponivel). Probes sem credenciais ou detalhes do banco.
- Logs HTTP estruturados: ID gerado, rota registrada, metodo, status e duracao; sem URL real, query, IP, corpo, JWT, senha, notas, dados de usuario. Erros inesperados retornam mensagem generica e nao imprimem parametros SQL na camada HTTP.
- Warning: >=500, >=1000ms, fila de notificacao atrasada >100 por mais de 5 min. Agregar externamente taxa 5xx, p95, readiness, atraso/falhas de fila; configurar alertas e testar entrega no provedor de hospedagem. Logs internos de startup/infra tambem devem ter acesso restrito e ser revisados.
- Sugestao operacional: alertar 5xx > 2% em 5 min, p95 > 1000 ms em 5 min, readiness falhando 3 vezes, fila atrasada >100. Ajustar aos volumes reais; nao existe provedor de alertas configurado nesta sessao.
