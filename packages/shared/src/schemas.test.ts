import { describe, it, expect } from 'vitest';
import { normalizeTzPhone, formatTzs, formatDuration, slugify, maskPhone } from './schemas.js';

describe('@ppv/shared utilities', () => {
  it('normalizes Tanzanian phone numbers', () => {
    expect(normalizeTzPhone('0788123456')).toBe('255788123456');
    expect(normalizeTzPhone('+255 657 779 003')).toBe('255657779003');
    expect(normalizeTzPhone('788123456')).toBe('255788123456');
    expect(normalizeTzPhone('12345')).toBeNull();
    expect(normalizeTzPhone('255512345678')).toBeNull();
  });

  it('formats integer TZS amounts', () => {
    expect(formatTzs(5000)).toBe('TZS 5,000');
    expect(formatTzs(0)).toBe('TZS 0');
    expect(formatTzs(-100)).toBe('TZS 0');
  });

  it('formats durations properly', () => {
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(formatDuration(0)).toBe('0:00');
  });

  it('slugifies titles safely', () => {
    expect(slugify('African Wildlife Documentary (4K)!')).toBe('african-wildlife-documentary-4k');
  });

  it('masks phone numbers', () => {
    expect(maskPhone('255788123456')).toBe('25578****456');
  });
});

