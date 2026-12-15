import type { LoanInput, Refinance } from './types';

/** Error messages (Bahasa Indonesia) for a refinance; empty when valid. */
export function validateRefinance(r: Refinance, loan: Pick<LoanInput, 'tenorMonths'>): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(r.month) || r.month < 1 || r.month >= loan.tenorMonths) {
    errors.push(`Take over: bulan harus antara 1 dan ${loan.tenorMonths - 1}.`);
  }
  if (!Number.isInteger(r.newTenorMonths) || r.newTenorMonths < 1 || r.newTenorMonths > 600) {
    errors.push('Take over: tenor baru minimal 1 bulan.');
  }
  if (r.segments.length === 0) errors.push('Take over: isi skema bunga bank baru.');
  r.segments.forEach((s, i) => {
    if (!Number.isInteger(s.months) || s.months < 1) errors.push(`Take over, jenjang ${i + 1}: lama periode minimal 1 bulan.`);
    if (!Number.isFinite(s.annualRate) || s.annualRate < 0 || s.annualRate >= 1) {
      errors.push(`Take over, jenjang ${i + 1}: suku bunga harus antara 0% dan 100%.`);
    }
  });
  const sum = r.segments.reduce((a, s) => a + s.months, 0);
  if (r.segments.length > 0 && Number.isInteger(r.newTenorMonths) && sum !== r.newTenorMonths) {
    errors.push(`Take over: total periode bunga (${sum} bln) harus sama dengan tenor baru (${r.newTenorMonths} bln).`);
  }
  const pct = (v: number | undefined, label: string) => {
    if (v !== undefined && (!Number.isFinite(v) || v < 0 || v >= 1)) errors.push(`Take over: ${label} harus antara 0% dan 100%.`);
  };
  pct(r.oldPenaltyPct, 'penalti bank lama');
  pct(r.provisiPct, 'provisi');
  const sen = (v: number | undefined, label: string) => {
    if (v !== undefined && (!Number.isInteger(v) || v < 0)) errors.push(`Take over: ${label} tidak boleh negatif.`);
  };
  sen(r.otherCosts, 'biaya lain');
  sen(r.cashDown, 'uang tunai');
  return errors;
}
