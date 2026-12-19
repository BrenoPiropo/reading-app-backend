# FS-01 — Recuperação do backend ReadingApp

## Conteúdo

- `src/`: 88 arquivos de implementação TypeScript, correspondentes aos 88 módulos JavaScript preservados em `dist/`.
- 82 fontes recuperadas de registros locais de edição; 6 reconstruídas a partir do código compilado e das declarações de tipos.
- Dois testes unitários históricos (`books.service.spec.ts`, `users.service.spec.ts`), um teste unitário novo de configuração e um teste HTTP novo e isolado em `test/`.
- Configurações originais, manifesto e lockfile de dependências, migrações, `.env.example` e cópia do `dist/` para comparação. Nenhum `.env` real ou `node_modules` faz parte do pacote.

## Validação realizada

O script `verify-recovery.cjs` transpila cada fonte com TypeScript e compara o resultado com o JavaScript original: 45 correspondências exatas (excluindo o comentário de source map), 43 correspondências de tokens após normalização de formatação, separadores e metadados de decorators; 0 divergências detectadas. As importações relativas e a sintaxe dos arquivos também foram verificadas. Isso não é uma prova completa de equivalência semântica nem uma validação do contêiner NestJS ou dos metadados de injeção de dependências.

Cinco verificações executáveis da função `validateEnvironment` passaram na recuperação inicial. Em uma segunda validação, uma cópia isolada com dependências disponíveis localmente (incluindo NestJS 10.4.20, em vez de 11.1.29 do lockfile) executou 16 testes unitários e 3 testes HTTP isolados com sucesso. O typecheck e o build nessa cópia falharam exclusivamente por ausência de `@nestjs/swagger`; não foi possível validar o lockfile oficial devido ao acesso indisponível ao registry npm. O build chegou a emitir os 88 módulos JavaScript, mas terminou com código de saída 1. As versões oficiais das dependências não foram alteradas.

## Como validar em um ambiente com internet

Execute em uma cópia separada do projeto, não no único backend existente. **Preserve o `dist` original antes de executar o build**: o Nest CLI está configurado para apagar o diretório de saída. O verificador exige os 88 hashes SHA-256 registrados em `recovery-baseline.sha256.json`; ele falha se a referência for substituída por uma recompilação. Em clone limpo, forneça o caminho mediante `RECOVERY_BASELINE`.

```powershell
powershell -NoProfile -File .\scripts\validate-fs01.ps1 -Push
```

O script exporta o commit Git para uma cópia limpa temporária (somente arquivos versionados), instala as dependências do lockfile, valida a referência original, executa typecheck, lint, testes, build e verifica a sintaxe de todos os 88 módulos JavaScript. Com `-Push`, publica o commit somente se todas essas etapas locais passarem. Use `-BaselinePath` se o `dist` original estiver em outro local. Não copie `.env` para a cópia de validação.

O teste HTTP existente usa um módulo isolado propositalmente. O CI foi ampliado para executá-lo e iniciar o backend compilado com um banco MySQL 8.0 descartável do próprio job: testa `/api/health` e a proteção JWT de `/api/books` sem token. Não usa credenciais de produção. Esse smoke test depende da inicialização da API e das migrations iniciais; ainda não foi executado no GitHub. A validação completa das regras de autorização, migrations/rollback e notificações permanece no backlog.

## Escopo e limitações

Esta recuperação preserva o comportamento do backend compilado; não corrige vulnerabilidades ou problemas já identificados no backlog. Os textos, comentários, tipos inferidos e formatação de fontes reconstruídas podem diferir dos originais. A origem e a versão exata de todos os testes anteriores não são recuperáveis. O código não foi instalado diretamente sobre o backend original, nem enviado a um repositório remoto. A FS-01 deve ser encerrada definitivamente somente após build, suíte de testes, validação de integração e versionamento do código recuperado.
