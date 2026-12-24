# Politica de dados e operacao — proposta tecnica (FS-30)

## Dados e finalidade
- Conta: nome, e-mail, hash de senha (nunca retornado), preferências; autenticar e gerir conta.
- Estante, sessoes, notas, resenhas e XP: manter historico e progresso. Notas/resenhas privadas por padrao; publicar requer escolha explicita e edicao volta a privado. Perfis publicos sao opt-in.
- Clubes: membros autorizados acessam mensagens/metas; convite privado restrito ao lider. Feed publica apenas conteudo expressamente autorizado.
- Push: token de instalacao e preferencias, desativacao quando sair; nao apresentar conteudo privado na notificacao.
- Fila offline: dados pendentes separados por conta/ambiente em SecureStore nativo; web mantém dados em memória, sem persistência equivalente. Cache de leitura inicial protegido, com expiração de sete dias. Excluir manualmente registros locais nao confirmados; desinstalacao/limpeza do app remove a fila e pode perder dados nao sincronizados. Nao usar dispositivos compartilhados para notas sensiveis.

## Escopo aprovado para o primeiro MVP
- Feed e publicação comunitária pública desligados na versão distribuível. Ranking global opcional; perfil de leitura compartilhado por consentimento. Clubes somente após homologação da moderação e configuração explícita em ambos os ambientes. Revogação de visibilidade e transferência de liderança de clubes preexistentes preservadas. O aviso técnico no aplicativo não substitui política definitiva aprovada.
- Denúncias registram autor, alvo, motivo e referência de mensagem quando existente; acesso restrito ao operador. Bloqueios ocultam o perfil, avatar, ranking e mensagens entre as contas, sem expulsar membros de clubes. A exclusão de conta remove vínculos de bloqueio e desvincula a identificação de denúncias; a retenção de conteúdo de denúncias deve ser aprovada pelo responsável. Não compartilhar logs da fila de denúncias.

## Direitos e controles tecnicos
- GET /api/users/me/export, com Bearer, retorna perfil, livros, sessoes, insights, resenhas, participacoes, mensagens/progresso proprios, eventos XP e missoes. Nao retorna hashes, tokens, credenciais, chaves de instalacao, dados de outros usuarios nem conteudo de outros membros.
- DELETE /api/users/:id, apenas mesma conta, corpo {currentPassword}, requer senha atual; FK cascades removem dados proprios do banco ativo. Líder de clube recebe 409 até transferir a liderança a outro membro por fluxo autenticado; não apagar conteúdo dos demais por efeito colateral. Casos sem sucessor exigem suporte. Tela de privacidade permite compartilhamento voluntario do JSON e exclusao com confirmacao e senha. Transferência disponível. Atendimento deve ser definido antes da distribuição; testar UI nativa e exportações grandes.
- O dispositivo ativo tenta limpar a fila apos exclusao confirmada. Sem exclusao remota dos dados locais em dispositivo desconectado. Backups podem reter dados temporariamente; prever registro restrito de exclusoes e reaplicacao apos restore, sem armazenar conteudo eliminado.
- Retencao proposta: conta e conteudo enquanto ativos; logs tecnicos 30 dias, backups 30 dias, fila offline ate confirmar/descartar, jobs finalizados 30 dias. Requisitos de retencao, base de tratamento, canal de solicitacoes e rotinas de expurgo devem ser aprovados pelo responsavel e implementados antes do release. Isto nao e uma declaracao de conformidade juridica.

## Observabilidade
- /api/health (liveness), /api/ready (DB SELECT 1 com timeout, 503 se indisponivel). Probes sem credenciais ou detalhes do banco.
- Logs HTTP estruturados: ID gerado, rota registrada, metodo, status e duracao; sem URL real, query, IP, corpo, JWT, senha, notas, dados de usuario. Erros inesperados retornam mensagem generica e nao imprimem parametros SQL na camada HTTP.
- Warning: >=500, >=1000ms, fila de notificacao atrasada >100 por mais de 5 min. Agregar externamente taxa 5xx, p95, readiness, atraso/falhas de fila; configurar alertas e testar entrega no provedor de hospedagem. Logs internos de startup/infra tambem devem ter acesso restrito e ser revisados.
- Sugestao operacional: alertar 5xx > 2% em 5 min, p95 > 1000 ms em 5 min, readiness falhando 3 vezes, fila atrasada >100. Ajustar aos volumes reais; nao existe provedor de alertas configurado nesta sessao.
