# Operação da versão candidata — FS-34, FS-51, FS-52, FS-54, FS-55
## Ambientes
| Ambiente | API | Banco | Social |
|---|---|---|---|
| Desenvolvimento | localhost / emulador 10.0.2.2 | banco local de desenvolvimento | desligado; ativável exclusivamente para QA isolado |
| Homologação | HTTPS exclusivo | readingapp_staging | desligado |
| Produção | HTTPS exclusivo | readingapp_production | desligado |

Configure .env.staging.example ou .env.production.example com valores reais fora do Git. NODE_ENV=production para ambos; APP_ENV é obrigatório no provisionamento. Use instâncias/usuários/segredos diferentes (inclusive JWT), banco sem portas públicas, provedor de e-mail e observabilidade separados. O Compose existente é para desenvolvimento local, não prova TLS. Configure reverse proxy HTTPS e só exponha a porta do proxy; health e ready devem responder HTTP 200. Configure EXPO_PUBLIC_API_URL no ambiente EAS correspondente, nunca use segredo no bundle público. Valide certificados, CORS, separação de contas e smoke. Não atribua URLs fictícias ao release.

## Backup e restore
- Configure conta somente de leitura suficiente para dump, chave independente aleatória de 32 bytes (hex), diretório de backup privado, cópia externa criptografada e alertas de falha/ausência para operador. Proteja backups e chave em locais separados; rotação exige manter chaves das gerações anteriores.
- node scripts/backup-release.cjs backup /private/backup.enc (não sobrescreve; dump consistente InnoDB e criptografia autenticada AES-256-GCM).
- node scripts/backup-release.cjs verify /private/backup.enc (valida autenticação).
- restore-test exige APP_ENV=development, servidor loopback, RESTORE_DB_NAME=readingapp_restore_<identificador> previamente criado, vazio e conta restrita a esse banco. Nunca aponte para a instância de produção. A verificação autentica antes de executar SQL; plaintext temporário deve permanecer em volume protegido. Compare contagens, referências, autenticação, exportação e regras de exclusão. Não promova dados restaurados antes de reaplicar solicitações de exclusão.
- Instale os exemplos systemd de ops/ somente no servidor Linux escolhido, ajuste paths e conta, configure timer e alerta, teste execução manual. Retenção provisória 30 dias; aplicar expurgo somente após verificar backup externo e aprovação de política. RPO proposto 24h, RTO 4h; medir em restore real antes de aprovar.
- Não há automação de expurgo externo ou replay de exclusões pós-restore aprovada. Não afirmar recuperação garantida.

## Deploy / rollback
1. CI verde em commit candidato, imagem imutável identificada por SHA/digest. Guarde digest anterior e configuração sem segredos.
2. Backup autenticado, restauração isolada e ensaio de migrations com cópia anonimizada. Execute migrations uma única vez em manutenção; confira schema e readiness.
3. Promova imagem para staging, execute smoke, teste app preview, confirme alertas e desempenho. Depois promova exatamente o mesmo digest para produção com env de produção.
4. Se falhar, retire tráfego e volte à imagem/configuração anterior se o schema for compatível; se não for, interrompa o deploy, faça recuperação assistida a partir de backup; não execute migration:revert automaticamente. Registre evidências e tempo.
5. AAB assinado por conta EAS/Play Console aprovada; teste fechado, aceite do responsável. Sem publicação automática. 
