import { validateEnvironment } from './environment';

describe('validateEnvironment', () => {
  const production = {
    NODE_ENV: 'production', DB_HOST: 'localhost', DB_PORT: '3306',
    DB_USER: 'test', DB_PASSWORD: 'test-only', DB_NAME: 'test_db',
    JWT_SECRET: 'x'.repeat(32), CORS_ORIGINS: 'https://example.invalid',
  };

  it('defaults to development', () => {
    expect(() => validateEnvironment({})).toThrow();
    expect(validateEnvironment({JWT_SECRET: 'x'.repeat(32)}).NODE_ENV).toBe('development');
  });

  it('rejects unknown env and invalid values', () => {
    expect(() => validateEnvironment({...production,NODE_ENV:'prod'})).toThrow();
    expect(() => validateEnvironment({...production,JWT_TTL_SECONDS:7200})).toThrow();
    expect(() => validateEnvironment({...production,DB_PORT:'abc'})).toThrow();
    expect(() => validateEnvironment({...production,JWT_SECRET:'development-only-change-me-123456'})).toThrow();
  });
  it('rejects missing production configuration', () => {
    expect(() => validateEnvironment({ NODE_ENV: 'production' })).toThrow();
  });

  it('rejects a short production JWT secret', () => {
    expect(() => validateEnvironment({ ...production, JWT_SECRET: 'short' })).toThrow();
  });

  it('requires allowed origins in production', () => {
    expect(() => validateEnvironment({ ...production, CORS_ORIGINS: '' })).toThrow();
  });

  it('rejects mixed release environments and insecure origins', () => {
    const staging = { ...production, APP_ENV: 'staging', DB_NAME: 'readingapp_staging' };
    expect(validateEnvironment(staging)).toMatchObject({APP_ENV:'staging'});
    expect(() => validateEnvironment({...staging,DB_NAME:'readingapp_production'})).toThrow();
    expect(() => validateEnvironment({...staging,CORS_ORIGINS:'http://localhost:8081'})).toThrow();
    expect(() => validateEnvironment({...staging,SOCIAL_ENABLED:'true'})).toThrow();
    expect(() => validateEnvironment({...staging,NODE_ENV:'development'})).toThrow();
  });

  it('accepts complete production configuration', () => {
    expect(validateEnvironment(production)).toEqual({ ...production, JWT_TTL_SECONDS: 3600 });
  });
});

