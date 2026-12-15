import type { LoanInput } from './types';

/** Returns a list of error messages (Bahasa Indonesia); empty when valid. */
export function validateLoan(input: LoanInput): string[] {
  const errors: string[] = [];
  const { principal, tenorMonths, segments } = input;

  if (!Number.isInteger(principal) || principal <= 0) {
    errors.push('Plafon kredit harus lebih dari 0.');
  }
  if (!Number.isInteger(tenorMonths) || tenorMonths < 1) {
    errors.push('Tenor minimal 1 bulan.');
  }
  if (segments.length === 0) {
    errors.push('Minimal harus ada 1 periode bunga.');
  }
  segments.forEach((s, i) => {
    const label = `Jenjang ${i + 1}`;
    if (!Number.isInteger(s.months) || s.months < 1) {
      errors.push(`${label}: lama periode minimal 1 bulan.`);
    }
    if (!Number.isFinite(s.annualRate) || s.annualRate < 0 || s.annualRate >= 1) {
      errors.push(`${label}: suku bunga harus antara 0% dan 100%.`);
    }
  });
  const sum = segments.reduce((acc, s) => acc + s.months, 0);
  if (segments.length > 0 && Number.isInteger(tenorMonths) && sum !== tenorMonths) {
    errors.push(`Total periode bunga (${sum} bln) harus sama dengan tenor (${tenorMonths} bln).`);
  }
  return errors;
}

export class LoanValidationError extends Error {
  constructor(public readonly errors: string[]) {
    super(errors.join(' '));
    this.name = 'LoanValidationError';
  }
}
