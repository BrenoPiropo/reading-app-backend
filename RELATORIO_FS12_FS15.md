# Relatorio FS-12 a FS-15 - ReadingApp

Data: 19/12/2026. Branch: fix/fs-12-fs-15-security.

## FS-12 - Autenticacao
- Configuracao rejeita ambiente desconhecido, segredo ausente/fraco por tamanho ou placeholder, TTL e portas invalidos.
- JWT HS256 com expiração padrao de 3600 segundos, configuravel entre 300 e 3600; versao da conta e claims de expiracao/emissao obrigatorias. Sem refresh: novo login apos expiracao.
- Login/cadastro: 5 requisicoes/minuto/IP/rota/instancia. Hash bcrypt custo 12, senha nova 8-72 caracteres e ate 72 bytes UTF-8. E-mail normalizado.
- POST /auth/logout (204) invalida tokens da conta por incremento condicional da versao; o mobile tenta revogar e remove token da memoria/SecureStore.
- Limites: logout offline nao garante revogacao remota, e logout online encerra todas as sessoes. Limite em memoria nao substitui rate limit distribuido.

## FS-13 - Perfil
- Projecao allowlist para GET/PATCH e cadastro interno; perfil de autenticacao retorna apenas identificacao.
- PATCH exige currentPassword para alterar e-mail ou senha, verifica e-mail unico, usa transacao e bloqueio de usuario; revoga tokens em alteracoes sensiveis.
- Nao retorna password, currentPassword, authVersion ou hash. Falhas inesperadas em gravacao sensivel sao convertidas em erro generico para nao logar parametros SQL.
- Testado com dois usuarios, senha incorreta, e-mail duplicado, falha forcada de banco, troca valida e login com senha nova; logs sem senhas testadas ou hash bcrypt.

## FS-14 - DTOs
- Limites e normalizacao em cadastro, perfil, clube e busca externa; null nao equivale a omissao para campos obrigatorios de patch; campos opcionais realmente nulos continuam permitidos (ex: pagina de anotacao).
- Projecoes explicitas de livros, sessoes, insights e resenhas; campos internos e relacionamentos nao solicitados nao sao serializados.
- Status derivado do progresso, como FS-06/07; status incoerente enviado pelo cliente e normalizado, total abaixo do progresso rejeitado. ValidationPipe rejeita campos extras.

## FS-15 - Clubes
- Criacao atomica de clube + lider; falha de criacao de lider reverte clube.
- Convite criptograficamente aleatorio, 12 caracteres hexadecimais, 24h; acesso exige clube privado, codigo valido e nao expirado.
- Rotacao/revogacao restritas ao lider; transicoes e ingresso usam transacao com bloqueio; publico invalida codigo, privado gera outro. Membros existentes preservados.
- Descoberta publica e painel privado continuam com projecoes separadas; somente lider visualiza convite.
- Migration 2026081200014 adiciona auth_version e invite_expires_at, revoga convites antigos. Tokens JWT anteriores sem version deixam de funcionar.

## Validacao
- Typecheck, ESLint e build NestJS aprovados.
- 65 testes unitarios, 26 testes HTTP e 26 testes de logica mobile aprovados (117 totais).
- MySQL 8.0.42 descartavel: 14 migrations, health 200, contrato FS12-FS15 aprovado. Rollback forcado de perfil e clube, rate limit 429, expiração/revogacao 401, controles de propriedade e rotacao confirmados.
- Novo contrato integrado incluído no workflow CI, sem executar GitHub Actions nesta sessao.
- Sem teste nativo em aparelho/emulador; telas sociais e perfil sensivel nao foram adicionadas (API disponivel). Sem deploy ou push. Diretorios originais fora do workspace nao foram alterados.
- Regressoes adicionais em MySQL real: FS-04/05 aprovadas (79 requisicoes HTTP) e FS-10/11 aprovadas (ciclo de anotacoes/resenhas, concorrencia e exclusao). Zero vinculos insight/sessao inconsistentes.
