import { describe, expect, it } from 'vitest';
import { formatMoney, fromMinorUnits, toMinorUnits } from './money';

describe('toMinorUnits', () => {
  it('converts whole and decimal major units to integer minor units', () => {
    expect(toMinorUnits(0)).toBe(0);
    expect(toMinorUnits(12.5)).toBe(1250);
    expect(toMinorUnits(150.5)).toBe(15050);
    expect(toMinorUnits(1234.56)).toBe(123456);
  });

  it('rounds floating-point edge cases to the nearest centavo', () => {
    expect(toMinorUnits(19.99)).toBe(1999);
    expect(toMinorUnits(0.1 + 0.2)).toBe(30);
    expect(toMinorUnits(0.29)).toBe(29);
    expect(toMinorUnits(999999.99)).toBe(99999999);
  });

  it('returns integers for negative amounts', () => {
    expect(toMinorUnits(-19.99)).toBe(-1999);
    expect(Number.isInteger(toMinorUnits(-0.1 - 0.2))).toBe(true);
  });
});

describe('fromMinorUnits', () => {
  it('converts integer minor units back to major units', () => {
    expect(fromMinorUnits(0)).toBe(0);
    expect(fromMinorUnits(1250)).toBe(12.5);
    expect(fromMinorUnits(123456)).toBe(1234.56);
    expect(fromMinorUnits(-500)).toBe(-5);
  });
});

describe('formatMoney', () => {
  it('formats positive amounts with symbol, grouping and 2 decimals', () => {
    expect(formatMoney(123456)).toBe('₱1,234.56');
    expect(formatMoney(5)).toBe('₱0.05');
    expect(formatMoney(1000000)).toBe('₱10,000.00');
  });

  it('formats zero', () => {
    expect(formatMoney(0)).toBe('₱0.00');
  });

  it('formats negative amounts with a leading minus sign', () => {
    expect(formatMoney(-500)).toBe('-₱5.00');
    expect(formatMoney(-123456)).toBe('-₱1,234.56');
    expect(formatMoney(-5)).toBe('-₱0.05');
  });
});
