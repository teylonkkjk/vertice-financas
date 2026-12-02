export interface GeneratedInstallment {
  installmentNumber: number;
  amountCents: bigint;
  dueDate: Date;
}

export function addMonthsSafe(baseDate: Date, monthsToAdd: number): Date {
  const year = baseDate.getUTCFullYear();
  const month = baseDate.getUTCMonth() + monthsToAdd;
  const day = baseDate.getUTCDate();

  const targetYear = year + Math.floor(month / 12);
  const targetMonth = ((month % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();

  return new Date(
    Date.UTC(targetYear, targetMonth, Math.min(day, lastDayOfTargetMonth))
  );
}

export function splitInstallments(
  totalCents: bigint,
  count: number,
  firstDueDate: Date
): GeneratedInstallment[] {
  if (totalCents <= 0n) {
    throw new Error("O valor total deve ser maior que zero.");
  }
  if (!Number.isInteger(count) || count < 1 || count > 120) {
    throw new Error("A quantidade de parcelas deve ser um inteiro entre 1 e 120.");
  }

  const divisor = BigInt(count);
  const baseInstallment = totalCents / divisor;
  const remainder = totalCents % divisor;

  return Array.from({ length: count }, (_, index) => ({
    installmentNumber: index + 1,
    amountCents: index === 0 ? baseInstallment + remainder : baseInstallment,
    dueDate: addMonthsSafe(firstDueDate, index),
  }));
}