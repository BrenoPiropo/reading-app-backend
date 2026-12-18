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

Execute em uma cópia separada do projeto, não no único backend existente. **Preserve o `dist` original antes de executar o build**: o Nest CLI está configurado para apagar o diretório de saída. O verificador deve ser executado antes do build, enquanto o `dist` é o original.

```powershell
npm ci
node verify-recovery.cjs
npm run typecheck
npm test -- --runInBand
npm run test:e2e -- --runInBand
npm run build
```

O teste HTTP usa um módulo isolado propositalmente e não valida autenticação, MySQL ou notificações reais. Depois de configurar o `.env` local com valores seguros, execute o backend em desenvolvimento e faça uma validação de integração com um banco de testes, nunca sobre dados de produção.

## Escopo e limitações

Esta recuperação preserva o comportamento do backend compilado; não corrige vulnerabilidades ou problemas já identificados no backlog. Os textos, comentários, tipos inferidos e formatação de fontes reconstruídas podem diferir dos originais. A origem e a versão exata de todos os testes anteriores não são recuperáveis. O código não foi instalado diretamente sobre o backend original, nem enviado a um repositório remoto. A FS-01 deve ser encerrada definitivamente somente após build, suíte de testes, validação de integração e versionamento do código recuperado.
