import { percentageBps } from "./money";

export interface TaxRatesBps {
  cbsBps: number;
  ibsEstadualBps: number;
  ibsMunicipalBps: number;
  impostoSeletivoBps: number;
}

export interface TaxCalculationBreakdown {
  baseCalculoCents: bigint;
  cbsCents: bigint;
  ibsEstadualCents: bigint;
  ibsMunicipalCents: bigint;
  impostoSeletivoCents: bigint;
  totalTaxCents: bigint;
  netAfterTaxCents: bigint;
  effectiveRateBps: number;
}

/**
 * Converte percentual decimal (ex: 8.8 para 8,80%) em basis points (880 bps).
 */
export function percentToBps(percent: number): number {
  if (!Number.isFinite(percent) || percent < 0) return 0;
  return Math.round(percent * 100);
}

/**
 * Calcula tributo sobre base em centavos usando basis points (10.000 bps = 100%)
 * com arredondamento half-up sem erro de ponto flutuante.
 */
export function applyBpsCents(baseCents: bigint, bps: number): bigint {
  if (baseCents <= 0n || bps <= 0) return 0n;
  return (baseCents * BigInt(bps) + 5_000n) / 10_000n;
}

export function calculateTaxesFromRatesCents(
  baseCalculoCents: bigint,
  rates: TaxRatesBps
): TaxCalculationBreakdown {
  const cbsCents = applyBpsCents(baseCalculoCents, rates.cbsBps);
  const ibsEstadualCents = applyBpsCents(baseCalculoCents, rates.ibsEstadualBps);
  const ibsMunicipalCents = applyBpsCents(baseCalculoCents, rates.ibsMunicipalBps);
  const impostoSeletivoCents = applyBpsCents(baseCalculoCents, rates.impostoSeletivoBps);

  const totalTaxCents =
    cbsCents + ibsEstadualCents + ibsMunicipalCents + impostoSeletivoCents;
  const netAfterTaxCents =
    baseCalculoCents > totalTaxCents ? baseCalculoCents - totalTaxCents : 0n;
  const effectiveRateBps =
    baseCalculoCents > 0n ? percentageBps(totalTaxCents, baseCalculoCents) : 0;

  return {
    baseCalculoCents,
    cbsCents,
    ibsEstadualCents,
    ibsMunicipalCents,
    impostoSeletivoCents,
    totalTaxCents,
    netAfterTaxCents,
    effectiveRateBps,
  };
}
