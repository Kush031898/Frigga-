import { describe, expect, it } from 'vitest';
import {
  extractErrorMessage,
  formatDuration,
  shortSha
} from '../src/utils/formatters.js';

describe('formatter utilities', () => {
  it('formats durations across ms, seconds, and minutes', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(450)).toBe('450ms');
    expect(formatDuration(4520)).toBe('4.5s');
    expect(formatDuration(125000)).toBe('2m 5s');
  });

  it('truncates commit hashes to 7 characters', () => {
    expect(shortSha('abcdef1234567890')).toBe('abcdef1');
    expect(shortSha('')).toBe('—');
  });

  it('extracts detailed backend validation error messages', () => {
    expect(
      extractErrorMessage({
        response: {
          data: {
            error: {
              message: 'Validation failed',
              details: [{ field: 'repoUrl', message: 'Invalid URL' }]
            }
          }
        }
      })
    ).toBe('repoUrl: Invalid URL');
  });
});
