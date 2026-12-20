import dotenv from 'dotenv';

dotenv.config();

const MIN_PROD_JWT_SECRET_LENGTH = 32;
const PLACEHOLDER_JWT_SECRETS = new Set([
  'replace-with-a-long-random-secret-key-at-least-32-chars',
  'changeme',
  'secret'
]);

function parsePositiveInt(name, rawValue, defaultValue, { min, max }) {
  if (rawValue === undefined || rawValue === '') {
    return defaultValue;
  }

  const trimmed = String(rawValue).trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid environment variable ${name}: must be a positive integer`);
  }

  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(
      `Invalid environment variable ${name}: must be an integer between ${min} and ${max}`
    );
  }

  return parsed;
}

function resolveJwtSecret(source, { isTest, isProduction }) {
  const value = source.JWT_SECRET;
  if (!value || !String(value).trim()) {
    if (isTest) return 'test-only-jwt-secret-key-min-32-chars';
    throw new Error('Missing required environment variable: JWT_SECRET');
  }

  const trimmed = String(value).trim();
  if (isProduction) {
    if (trimmed.length < MIN_PROD_JWT_SECRET_LENGTH) {
      throw new Error(
        `Invalid environment variable JWT_SECRET: must be at least ${MIN_PROD_JWT_SECRET_LENGTH} characters in production`
      );
    }
    if (PLACEHOLDER_JWT_SECRETS.has(trimmed.toLowerCase())) {
      throw new Error(
        'Invalid environment variable JWT_SECRET: placeholder secret is not allowed in production'
      );
    }
  }

  return trimmed;
}

/**
 * Parses and validates runtime environment configuration.
 * Exported separately so tests can verify validation edge cases directly.
 */
export function loadEnv(source = process.env) {
  const nodeEnv = source.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const isTest = nodeEnv === 'test';

  return {
    nodeEnv,
    isProduction,
    isTest,
    port: parsePositiveInt('PORT', source.PORT, 5000, { min: 1, max: 65535 }),
    mongodbUri: source.MONGODB_URI || 'mongodb://127.0.0.1:27017/deploypulse',
    jwtSecret: resolveJwtSecret(source, { isTest, isProduction }),
    jwtExpiresIn: source.JWT_EXPIRES_IN || '7d',
    clientUrl: (source.CLIENT_URL || 'http://localhost:5173').trim().replace(/\/+$/, ''),
    bcryptRounds: parsePositiveInt('BCRYPT_ROUNDS', source.BCRYPT_ROUNDS, isTest ? 4 : 10, {
      min: isTest ? 4 : 8,
      max: 15
    }),
    simulationStepMs: parsePositiveInt('SIMULATION_STEP_MS', source.SIMULATION_STEP_MS, 1500, {
      min: 10,
      max: 60000
    })
  };
}

export const env = loadEnv(process.env);
