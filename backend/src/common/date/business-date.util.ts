export type MonthYear = {
  month: number;
  year: number;
};

export type YearMonthDay = {
  year: number;
  month: number;
  day: number;
};

export const DEFAULT_BUSINESS_TIMEZONE = 'America/Sao_Paulo';

export function getBusinessTimeZone(): string {
  const configured = process.env.BUSINESS_TIMEZONE?.trim();
  return configured && configured.length > 0
    ? configured
    : DEFAULT_BUSINESS_TIMEZONE;
}

export function getBusinessDateParts(
  referenceDate: Date = new Date(),
  timeZone: string = getBusinessTimeZone(),
): YearMonthDay {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(referenceDate);
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);

  return { year, month, day };
}

export function getBusinessTodayUtcDate(
  referenceDate: Date = new Date(),
  timeZone: string = getBusinessTimeZone(),
): Date {
  const { year, month, day } = getBusinessDateParts(referenceDate, timeZone);
  return new Date(Date.UTC(year, month - 1, day));
}

export function getLastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function clampDayToMonth(
  day: number,
  month: number,
  year: number,
): number {
  return Math.min(day, getLastDayOfMonth(year, month));
}

export function addMonths(monthYear: MonthYear, offset: number): MonthYear {
  const totalMonths = monthYear.year * 12 + (monthYear.month - 1) + offset;
  const year = Math.floor(totalMonths / 12);
  const month = ((totalMonths % 12) + 12) % 12 + 1;

  return { month, year };
}

export function compareMonthYear(left: MonthYear, right: MonthYear): number {
  if (left.year !== right.year) {
    return left.year - right.year;
  }

  return left.month - right.month;
}

/**
 * Opção A ("melhor dia de compra"):
 * compras feitas no dia exato do fechamento (day >= effectiveClosingDay)
 * já entram na fatura seguinte. O closingDay é limitado (clamped) ao último
 * dia real do mês para evitar colisões em meses curtos como Fevereiro.
 */
export function calculateInvoiceCycle(
  purchaseDate: Date,
  closingDay: number,
  dueDay: number,
): MonthYear {
  const day = purchaseDate.getUTCDate();
  const purchaseMonth = purchaseDate.getUTCMonth() + 1;
  const purchaseYear = purchaseDate.getUTCFullYear();
  const effectiveClosingDay = clampDayToMonth(
    closingDay,
    purchaseMonth,
    purchaseYear,
  );

  let cycle: MonthYear = {
    month: purchaseMonth,
    year: purchaseYear,
  };

  if (day >= effectiveClosingDay) {
    cycle = addMonths(cycle, 1);
  }

  if (dueDay < closingDay) {
    cycle = addMonths(cycle, 1);
  }

  return cycle;
}

export function getCurrentCycleMonthYear(
  creditCard: { closingDay: number; dueDay: number } | null,
  referenceDate: Date = new Date(),
  timeZone: string = getBusinessTimeZone(),
): MonthYear {
  const today = getBusinessTodayUtcDate(referenceDate, timeZone);

  if (!creditCard) {
    return {
      month: today.getUTCMonth() + 1,
      year: today.getUTCFullYear(),
    };
  }

  return calculateInvoiceCycle(today, creditCard.closingDay, creditCard.dueDay);
}
