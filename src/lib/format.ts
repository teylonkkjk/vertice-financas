export function toBigIntSafe(value: string | bigint | number | null | undefined): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(Math.trunc(value));
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    return BigInt(value.trim());
  }
  return 0n;
}

export function formatBRL(value: string | bigint | number | null | undefined): string {
  const cents = toBigIntSafe(value);
  const isNegative = cents < 0n;
  const abs = isNegative ? -cents : cents;
  const reais = abs / 100n;
  const centavos = (abs % 100n).toString().padStart(2, "0");
  const formatted = reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${isNegative ? "-R$ " : "R$ "}${formatted},${centavos}`;
}

export function centsToFloatForChart(value: string | bigint | number | null | undefined): number {
  const cents = toBigIntSafe(value);
  return Number(cents) / 100;
}

export function formatDateBR(input: string | Date | null | undefined): string {
  if (!input) return "—";
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

export function toIsoDateInput(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function calcDeltaPercent(
  currentStr: string | bigint,
  previousStr: string | bigint
): number | null {
  const current = toBigIntSafe(currentStr);
  const previous = toBigIntSafe(previousStr);
  if (previous === 0n) {
    if (current === 0n) return 0;
    return null;
  }
  const diff = current - previous;
  const absPrev = previous < 0n ? -previous : previous;
  return Number((diff * 1000n) / absPrev) / 10;
}

export function formatDateTimeBR(input: string | Date | null | undefined): string {
  if (!input) return "—";
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function centsToInputBRL(value: string | bigint | number | null | undefined): string {
  const cents = toBigIntSafe(value);
  const abs = cents < 0n ? -cents : cents;
  const reais = abs / 100n;
  const centavos = (abs % 100n).toString().padStart(2, "0");
  return `${cents < 0n ? "-" : ""}${reais},${centavos}`;
}

export function formatBpsPercent(bps: number | null | undefined): string {
  if (bps === null || bps === undefined) return "—";
  return `${(bps / 100).toFixed(2).replace(".", ",")}%`;
}