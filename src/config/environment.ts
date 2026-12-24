export function validateEnvironment(config: Record<string, unknown>) {
  const env = String(config.NODE_ENV ?? 'development');
  if (!['development', 'test', 'production'].includes(env)) throw new Error('NODE_ENV invalido.');
  const secret = String(config.JWT_SECRET ?? (env === 'test' ? 'test-only-secret-not-for-production-123456' : ''));
  if (secret.trim().length < 32 || /^(development-only|replace-with|changeme)/i.test(secret)) throw new Error('JWT_SECRET deve ser configurado com ao menos 32 caracteres.');
  const ttl = Number(config.JWT_TTL_SECONDS ?? 3600);
  if (!Number.isInteger(ttl) || ttl < 300 || ttl > 3600) throw new Error('JWT_TTL_SECONDS deve estar entre 300 e 3600.');
  const port = Number(config.DB_PORT ?? 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DB_PORT invalida.');
  const appPort = Number(config.PORT ?? 3000);
  if (!Number.isInteger(appPort) || appPort < 1 || appPort > 65535) throw new Error('PORT invalida.');
  const rss=Number(config.OPERATIONS_RSS_LIMIT_MB??512);
  if(!Number.isInteger(rss)||rss<64||rss>65536)throw new Error('OPERATIONS_RSS_LIMIT_MB invalido.');
  if(config.OBSERVABILITY_ENABLED==='true'&&(!/^[a-f0-9]{64}$/i.test(String(config.OBSERVABILITY_READ_TOKEN??''))||config.OBSERVABILITY_READ_TOKEN===secret))throw new Error('Observabilidade exige token exclusivo de 32 bytes hexadecimais.');
  if(config.OBSERVABILITY_MOBILE_ENABLED==='true'&&config.OBSERVABILITY_PERSIST_ENABLED!=='true')throw new Error('Mobile diagnostics require persistent collection.');
  if(config.OBSERVABILITY_PERSIST_ENABLED==='true'&&config.OBSERVABILITY_ENABLED!=='true')throw new Error('Persistent collection requires observability.');
  const stage = config.APP_ENV === undefined ? undefined : String(config.APP_ENV);
  if(!['0','1'].includes(String(config.TRUST_PROXY_HOPS??'0')))throw new Error('TRUST_PROXY_HOPS deve ser 0 ou 1.');
  if (stage && !['development', 'staging', 'production'].includes(stage)) throw new Error('APP_ENV inválido.');
  if (stage === 'staging' || stage === 'production') {
    if (env !== 'production') throw new Error('Release exige NODE_ENV=production.');
    if (config.DB_NAME !== 'readingapp_' + stage) throw new Error('Banco incompatível com APP_ENV.');
    const origins = String(config.CORS_ORIGINS ?? '').split(',').map(x => x.trim());
    if (!origins.length || origins.some(x => !/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/i.test(x))) throw new Error('Release exige origens HTTPS.');
    if (config.SOCIAL_ENABLED === 'true' && config.CLUBS_MODERATION_READY !== 'true') throw new Error('Clubes não homologados.');
    if (config.COMMUNITY_ENABLED === 'true') throw new Error('Feed público desativado.');
    if(config.DB_MIGRATIONS_RUN==='true')throw new Error('Release exige migration executada separadamente.');
  }
  if (env === 'production') {
    const required = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'CORS_ORIGINS'];
    const missing = required.filter(key => !config[key]);
    if (missing.length) throw new Error('Variaveis obrigatorias ausentes: ' + missing.join(', '));
  }
  return { ...config, NODE_ENV: env, JWT_SECRET: secret, JWT_TTL_SECONDS: ttl };
}
