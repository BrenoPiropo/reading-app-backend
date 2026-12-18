export function validateEnvironment(config: Record<string, unknown>) {
  const env = String(config.NODE_ENV || 'development');
  const required = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET'];
  if (env === 'production') {
    const missing = required.filter((key) => !config[key]);
    if (missing.length) throw new Error(`Variáveis obrigatórias ausentes: ${missing.join(', ')}`);
    if (String(config.JWT_SECRET).length < 32) throw new Error('JWT_SECRET deve ter ao menos 32 caracteres.');
    if (!config.CORS_ORIGINS) throw new Error('CORS_ORIGINS é obrigatório em produção.');
  }
  return { ...config, NODE_ENV: env };
}
