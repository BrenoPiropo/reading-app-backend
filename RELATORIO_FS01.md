# Relatório de execução — FS-01

**Data:** 19/12/2026  
**Prioridade:** P0 (crítica)  
**Status:** parcial — recuperação, versionamento local e automação preparados; validação oficial e publicação bloqueadas pelo ambiente.

## 1. Objetivo e escopo

Restabelecer uma base segura, recuperável e reproduzível para evoluir o backend ReadingApp. O trabalho usa o repositório `reading-app-backend-recovery`, separado da pasta original `C:\Users\Breno Piropo\reading-app-backend`, cujo `dist` e `.env` real foram preservados. Nenhuma regra de negócio, versão de dependência, código mobile ou dado de banco foi alterado nesta etapa.

## 2. O que foi realizado

1. Confirmados 88 módulos TypeScript recuperados (82 de histórico local de edição e seis reconstruídos do compilado), três arquivos de testes unitários e um arquivo de testes HTTP isolados. A recuperação inicial já estava versionada no commit `656a462`.
2. Gerado `recovery-baseline.sha256.json` com 88 hashes SHA-256 do JavaScript de referência. Todos coincidiram com a cópia do `dist` original.
3. Fortalecido `verify-recovery.cjs` para validar a integridade da referência antes da comparação, aceitar `RECOVERY_BASELINE` e rejeitar uma recompilação diferente da referência. Testado tanto com o `dist` recuperado quanto com o diretório original; também testado o caso negativo com o `dist` da validação alternativa.
4. Criado `scripts/validate-fs01.ps1`: exporta apenas o commit Git para uma pasta temporária, sem incluir `.env`, `node_modules`, `dist` ou histórico bruto de recuperação; executa `npm ci --legacy-peer-deps`, verificação do fonte, typecheck, lint, testes unitários, testes HTTP, build e checagem de sintaxe dos 88 módulos gerados. `-Push` envia o commit somente depois das verificações locais.
5. Expandido `.github/workflows/ci.yml` para executar os testes HTTP além dos testes unitários, compilação, lint, typecheck e auditoria já previstos. Preparado MySQL 8.0 isolado e temporário do job, com credenciais fictícias específicas de CI.
6. Criado `scripts/smoke-fs01.cjs` para iniciar o backend compilado, aguardar a rota `/api/health` e verificar HTTP 401 de `/api/books` sem JWT. O guard de ambiente rejeita a execução fora do ambiente descartável do GitHub Actions. Não usa a base real do usuário.
7. Criado e verificado backup do histórico Git em formato bundle. O repositório remoto privado `BrenoPiropo/reading-app-backend` já estava criado e configurado como `origin`. O `.env` real, dependências, compilados e material bruto de recuperação continuam ignorados.

## 3. Evidências e resultados

| Verificação | Resultado |
|---|---|
| Integridade SHA-256 da referência | 88/88 aprovados |
| Comparação estática do fonte | 45 exatas, 43 normalizadas, zero divergências detectadas |
| Referência diferente (regressão negativa) | Rejeitada, saída 1 |
| Sintaxe do script PowerShell e do smoke Node; parsing do YAML | Aprovados |
| Smoke fora do ambiente isolado | Rejeitado como esperado |
| Exportação Git limpa do commit | Aprovada |
| Testes unitários no ambiente alternativo | 16/16 aprovados (3 suítes) |
| HTTP isolado no ambiente alternativo | 3/3 aprovados (1 suíte) |
| Lint no ambiente alternativo | Saída 0; na auditoria anterior, 92 arquivos sem avisos ou erros |
| Typecheck alternativo | TS2307: `@nestjs/swagger` indisponível; saída 2 |
| Build alternativo anterior | 88 JS emitidos e sintaxe aprovada, mas Nest build saiu com erro |
| Instalação oficial em exportação limpa | `npm ci` falhou com `Exit handler never called!`, saída 1; a rede do ambiente está restrita |
| Smoke com MySQL real descartável | Preparado, não executado; Docker local sem engine disponível e CI não confirmado |
| Push e CI remoto | Pendente; tentativa de acesso ao GitHub por CLI falhou na resolução DNS |

A comparação normalizada ignora diferenças de formatação, separadores e metadados de decorators: não comprova equivalência semântica de toda a aplicação. O ambiente alternativo tem versões distintas das previstas no lockfile, inclusive NestJS 10.4.20 em vez de 11.1.29; portanto seus testes não substituem a validação oficial.

## 4. Critérios de aceite

- **Concluídos:** recuperar `src` e `test`, preservar o artefato original, comprovar a integridade da referência, criar histórico Git local seguro e remoto privado, preparar validação reproduzível e CI.
- **Em aberto:** instalar exatamente o lockfile, passar typecheck/lint/testes/build oficiais em cópia limpa, publicar commits no remoto, verificar o CI e realizar o smoke com MySQL descartável.

## 5. Como encerrar a FS-01

No PowerShell normal, com rede disponível:

```powershell
cd 'C:\Users\Breno Piropo\Documents\Codex\2026-12-18\new-chat\reading-app-backend-recovery'
powershell -NoProfile -File .\scripts\validate-fs01.ps1 -Push
```

Se a referência `dist` da recuperação foi movida, informe `-BaselinePath 'C:\Users\Breno Piropo\reading-app-backend\dist'`. O script preserva a cópia temporária para permitir diagnóstico. Confirme a execução do workflow Backend CI no GitHub e os logs das etapas, sem compartilhar credenciais. Se houver nova falha, corrija a causa e reexecute; não altere as versões apenas para ocultar o erro. Não execute migrations sobre o banco real para esta validação.

**Conclusão:** a etapa de recuperação deixou de ser um bloqueio de código-fonte, mas ainda não é possível declarar a FS-01 encerrada. A FS-02 deve iniciar depois da confirmação das verificações oficiais acima.
