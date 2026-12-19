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
  if (env === 'production') {
    const required = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'CORS_ORIGINS'];
    const missing = required.filter(key => !config[key]);
    if (missing.length) throw new Error('Variaveis obrigatorias ausentes: ' + missing.join(', '));
  }
  return { ...config, NODE_ENV: env, JWT_SECRET: secret, JWT_TTL_SECONDS: ttl };
}
