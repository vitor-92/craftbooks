import type { AppConfig } from './types.js';

/** Taxes and exchange rate, to work out how much reaches the bank account (Brazil). Editable in Settings. */
export interface FinanceConfig {
  /** US tax withholding on royalties (Brazil has no tax treaty: 30%). */
  usWithholding: number;
  /** Loss when converting USD→BRL (exchange/bank spread). An estimate. */
  fxSpread: number;
  /**
   * Brazilian income tax rate (carnê-leão) on the royalty. 0 = don't calculate.
   * Tax withheld in the US is credited back (US–Brazil reciprocity), so something is only
   * left to pay if the Brazilian rate is higher than the US withholding.
   */
  brIncomeTax: number;
  /** Manual exchange rate, used when the automatic quote fails. */
  usdBrlFallback: number;
}

export const DEFAULT_FINANCE: FinanceConfig = { usWithholding: 0.3, fxSpread: 0.02, brIncomeTax: 0, usdBrlFallback: 5.5 };

let fxCache: { rate: number; at: string; source: 'auto' | 'manual'; fetched: number } | null = null;

/** USD→BRL rate (commercial, bid), cached for 6 h; falls back to the manual value when offline. */
export async function usdBrl(cfg: AppConfig) {
  if (fxCache && Date.now() - fxCache.fetched < 6 * 3600_000) return fxCache;
  try {
    const r = await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL', { signal: AbortSignal.timeout(4000) });
    const j: any = await r.json();
    const rate = Number(j?.USDBRL?.bid);
    if (!rate || !isFinite(rate)) throw new Error('invalid exchange rate');
    fxCache = { rate, at: String(j.USDBRL.create_date ?? new Date().toISOString()), source: 'auto', fetched: Date.now() };
  } catch {
    const f = { ...DEFAULT_FINANCE, ...(cfg.finance ?? {}) };
    fxCache = { rate: f.usdBrlFallback, at: new Date().toISOString(), source: 'manual', fetched: Date.now() - 5.5 * 3600_000 }; // retry in 30 min
  }
  return fxCache;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Per-sale cascade: price → Amazon → printing → royalty → US withholding → exchange → your account. */
export function earnings(price: number, rate: number, printCost: number, fx: { rate: number; at: string; source: string }, finance: FinanceConfig) {
  const amazonFee = price * (1 - rate);
  const gross = price * rate - printCost; // gross profit (royalty)
  const withholding = Math.max(0, gross) * finance.usWithholding;
  const netUsd = gross - withholding; // net profit in USD
  const brlBeforeTax = netUsd * fx.rate * (1 - finance.fxSpread);
  // carnê-leão: Brazilian income tax on the gross royalty, minus the tax already paid in the US (credit)
  const brTaxDue = Math.max(0, gross) * finance.brIncomeTax * fx.rate; // Brazilian tax on the royalty
  const brCredit = Math.min(brTaxDue, withholding * fx.rate); // credit for what was paid in the US
  const brTax = brTaxDue - brCredit;
  const brl = brlBeforeTax - brTax;
  return {
    price: r2(price),
    rate,
    amazonFee: r2(amazonFee),
    printCost: r2(printCost),
    gross: r2(gross),
    withholding: r2(withholding),
    netUsd: r2(netUsd),
    fx,
    fxLoss: r2(netUsd * fx.rate * finance.fxSpread),
    brTax: r2(brTax),
    brTaxDue: r2(brTaxDue),
    brCredit: r2(brCredit),
    brl: r2(brl),
    finance,
  };
}
