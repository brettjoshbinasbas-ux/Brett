import { CURRENCY_SYMBOL, MINOR_UNIT_FACTOR } from '../config/currency';

/** Convert a major-unit amount (e.g. 12.50) to integer minor units (1250). */
export function toMinorUnits(major: number): number {
  return Math.round(major * MINOR_UNIT_FACTOR);
}

/** Convert integer minor units (1250) to a major-unit amount (12.5). */
export function fromMinorUnits(minor: number): number {
  return minor / MINOR_UNIT_FACTOR;
}

/** Format integer minor units as a currency string, e.g. 123456 -> "₱1,234.56". */
export function formatMoney(minor: number): string {
  const negative = minor < 0;
  const absolute = Math.abs(minor);
  const whole = Math.floor(absolute / MINOR_UNIT_FACTOR);
  const fraction = absolute % MINOR_UNIT_FACTOR;
  const wholeText = whole.toLocaleString('en-US');
  const fractionText = String(fraction).padStart(2, '0');
  return `${negative ? '-' : ''}${CURRENCY_SYMBOL}${wholeText}.${fractionText}`;
}
