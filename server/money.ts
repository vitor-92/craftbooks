import type { AppConfig } from './types.js';

/** Impostos e câmbio para calcular quanto chega na conta (Brasil). Editável em Config. */
export interface FinanceConfig {
  /** Retenção de imposto dos EUA sobre royalties (Brasil não tem tratado: 30%). */
  usWithholding: number;
  /** Perda na conversão USD→BRL (spread do câmbio/banco). Estimativa. */
  fxSpread: number;
  /**
   * Alíquota de IR no Brasil (carnê-leão) sobre o royalty. 0 = não calcular.
   * O imposto retido nos EUA é compensado (reciprocidade EUA–Brasil), então só sobra
   * diferença se a alíquota daqui passar da retenção de lá.
   */
  brIncomeTax: number;
  /** Cotação manual, usada se a cotação automática falhar. */
  usdBrlFallback: number;
}

export const DEFAULT_FINANCE: FinanceConfig = { usWithholding: 0.3, fxSpread: 0.02, brIncomeTax: 0, usdBrlFallback: 5.5 };

let fxCache: { rate: number; at: string; source: 'auto' | 'manual'; fetched: number } | null = null;

/** Cotação do dólar (comercial, compra) com cache de 6 h; cai para o valor manual sem internet. */
export async function usdBrl(cfg: AppConfig) {
  if (fxCache && Date.now() - fxCache.fetched < 6 * 3600_000) return fxCache;
  try {
    const r = await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL', { signal: AbortSignal.timeout(4000) });
    const j: any = await r.json();
    const rate = Number(j?.USDBRL?.bid);
    if (!rate || !isFinite(rate)) throw new Error('cotação inválida');
    fxCache = { rate, at: String(j.USDBRL.create_date ?? new Date().toISOString()), source: 'auto', fetched: Date.now() };
  } catch {
    const f = { ...DEFAULT_FINANCE, ...(cfg.finance ?? {}) };
    fxCache = { rate: f.usdBrlFallback, at: new Date().toISOString(), source: 'manual', fetched: Date.now() - 5.5 * 3600_000 }; // tenta de novo em 30 min
  }
  return fxCache;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Cascata por venda: preço → Amazon → impressão → royalty → retenção EUA → câmbio → sua conta. */
export function earnings(price: number, rate: number, printCost: number, fx: { rate: number; at: string; source: string }, finance: FinanceConfig) {
  const amazonFee = price * (1 - rate);
  const gross = price * rate - printCost; // lucro bruto (royalty)
  const withholding = Math.max(0, gross) * finance.usWithholding;
  const netUsd = gross - withholding; // lucro líquido em dólar
  const brlBeforeTax = netUsd * fx.rate * (1 - finance.fxSpread);
  // carnê-leão: IR brasileiro sobre o royalty bruto, menos o imposto já pago nos EUA (compensação)
  const brTaxDue = Math.max(0, gross) * finance.brIncomeTax * fx.rate; // IR daqui sobre o royalty
  const brCredit = Math.min(brTaxDue, withholding * fx.rate); // abatimento do que foi pago nos EUA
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
