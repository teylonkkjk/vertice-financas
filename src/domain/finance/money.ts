const BRL_DECIMAL_REGEX = /^-?\s*(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?$/;

export function parseBRLToCents(input: string): bigint {
  const trimmed = input.trim();
  const match = BRL_DECIMAL_REGEX.exec(trimmed);
  if (!match) {
    throw new Error(`Valor monetário inválido: "${input}"`);
  }

  const isNegative = trimmed.startsWith("-");
  const integerPart = match[1].replace(/\./g, "");
  const decimalPart = (match[2] ?? "").padEnd(2, "0");

  const absoluteCents = BigInt(integerPart) * 100n + BigInt(decimalPart);
  return isNegative && absoluteCents > 0n ? -absoluteCents : absoluteCents;
}

export function formatCentsToBRL(cents: bigint): string {
  const isNegative = cents < 0n;
  const abs = isNegative ? -cents : cents;
  const reais = abs / 100n;
  const centavos = (abs % 100n).toString().padStart(2, "0");

  const reaisFormatted = reais
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  return `${isNegative ? "-R$ " : "R$ "}${reaisFormatted},${centavos}`;
}

export function sumCents(values: readonly bigint[]): bigint {
  return values.reduce((acc, value) => acc + value, 0n);
}

export function percentageBps(partCents: bigint, totalCents: bigint): number {
  if (totalCents <= 0n) return 0;
  return Number((partCents * 10_000n) / totalCents);
}