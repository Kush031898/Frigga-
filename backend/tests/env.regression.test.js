import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';

const STRONG_SECRET = 'a-very-strong-production-secret-key-32-plus-chars';

describe('env validation regression tests', () => {
  it('loads sensible defaults in test mode without JWT_SECRET', () => {
    const cfg = loadEnv({ NODE_ENV: 'test' });
    expect(cfg.isTest).toBe(true);
    expect(cfg.port).toBe(5000);
    expect(cfg.bcryptRounds).toBe(4);
    expect(cfg.simulationStepMs).toBe(1500);
    expect(cfg.jwtSecret).toBe('test-only-jwt-secret-key-min-32-chars');
  });

  it('accepts valid production configuration with strong JWT_SECRET', () => {
    const cfg = loadEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      BCRYPT_ROUNDS: '12',
      SIMULATION_STEP_MS: '2000',
      JWT_SECRET: STRONG_SECRET
    });
    expect(cfg.isProduction).toBe(true);
    expect(cfg.port).toBe(8080);
    expect(cfg.bcryptRounds).toBe(12);
    expect(cfg.simulationStepMs).toBe(2000);
    expect(cfg.jwtSecret).toBe(STRONG_SECRET);
  });

  it('accepts boundary values for PORT, BCRYPT_ROUNDS, and SIMULATION_STEP_MS', () => {
    const lowTest = loadEnv({
      NODE_ENV: 'test',
      PORT: '1',
      BCRYPT_ROUNDS: '4',
      SIMULATION_STEP_MS: '10'
    });
    expect(lowTest.port).toBe(1);
    expect(lowTest.bcryptRounds).toBe(4);
    expect(lowTest.simulationStepMs).toBe(10);

    const highProd = loadEnv({
      NODE_ENV: 'production',
      PORT: '65535',
      BCRYPT_ROUNDS: '15',
      SIMULATION_STEP_MS: '60000',
      JWT_SECRET: STRONG_SECRET
    });
    expect(highProd.port).toBe(65535);
    expect(highProd.bcryptRounds).toBe(15);
    expect(highProd.simulationStepMs).toBe(60000);
  });

  it.each(['abc', '0', '-5', '3.14', '5000px', '   ', '65536'])(
    'rejects invalid PORT value: %j',
    (port) => {
      expect(() => loadEnv({ NODE_ENV: 'test', PORT: port })).toThrow(/PORT/);
    }
  );

  it.each(['abc', '0', '-1', '3', '16', '10.5'])('rejects invalid BCRYPT_ROUNDS in test: %j', (rounds) => {
    expect(() => loadEnv({ NODE_ENV: 'test', BCRYPT_ROUNDS: rounds })).toThrow(/BCRYPT_ROUNDS/);
  });

  it('enforces stricter minimum BCRYPT_ROUNDS outside test mode', () => {
    expect(() =>
      loadEnv({ NODE_ENV: 'production', BCRYPT_ROUNDS: '7', JWT_SECRET: STRONG_SECRET })
    ).toThrow(/BCRYPT_ROUNDS/);
    expect(() =>
      loadEnv({ NODE_ENV: 'development', BCRYPT_ROUNDS: '4', JWT_SECRET: 'dev-secret' })
    ).toThrow(/BCRYPT_ROUNDS/);
  });

  it.each(['abc', '0', '-100', '9', '60001', '1500.5'])(
    'rejects invalid SIMULATION_STEP_MS value: %j',
    (ms) => {
      expect(() => loadEnv({ NODE_ENV: 'test', SIMULATION_STEP_MS: ms })).toThrow(
        /SIMULATION_STEP_MS/
      );
    }
  );

  it('rejects missing or whitespace-only JWT_SECRET outside test mode', () => {
    expect(() => loadEnv({ NODE_ENV: 'development' })).toThrow(/JWT_SECRET/);
    expect(() => loadEnv({ NODE_ENV: 'development', JWT_SECRET: '   ' })).toThrow(/JWT_SECRET/);
    expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
  });

  it('strips trailing slashes from CLIENT_URL for exact CORS origin matching', () => {
    const cfg = loadEnv({
      NODE_ENV: 'test',
      CLIENT_URL: 'https://deploypulse.vercel.app///'
    });
    expect(cfg.clientUrl).toBe('https://deploypulse.vercel.app');
  });

  it('rejects weak or placeholder JWT_SECRET in production', () => {
    expect(() => loadEnv({ NODE_ENV: 'production', JWT_SECRET: 'too-short-secret' })).toThrow(
      /at least 32 characters/
    );
    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'replace-with-a-long-random-secret-key-at-least-32-chars'
      })
    ).toThrow(/placeholder secret/);
  });
});
