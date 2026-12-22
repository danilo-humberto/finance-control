export type CurrencyCode = 'BRL' | 'USD' | 'EUR';

export const currencyLocales: Record<CurrencyCode, string> = {
  BRL: 'pt-BR',
  USD: 'en-US',
  EUR: 'de-DE',
};

export function createCurrencyFormatter(currency: CurrencyCode) {
  return new Intl.NumberFormat(currencyLocales[currency], {
    style: 'currency',
    currency,
  });
}

export function formatCurrencyAmount(
  value: number,
  currency: CurrencyCode = 'BRL',
) {
  const normalizedValue = Object.is(value, -0) ? 0 : value;
  return createCurrencyFormatter(currency).format(normalizedValue);
}

export function formatSignedBalance(
  value: number,
  formatCurrency: (amount: number) => string,
) {
  const normalizedValue = Object.is(value, -0) ? 0 : value;
  const formattedAbsolute = formatCurrency(Math.abs(normalizedValue));

  if (normalizedValue < 0) {
    return `-${formattedAbsolute}`;
  }

  return formattedAbsolute;
}

export function formatTransactionAmount(
  amount: number,
  isIncome: boolean,
  formatCurrency: (value: number) => string,
) {
  const prefix = isIncome ? '+' : '-';
  return `${prefix} ${formatCurrency(Math.abs(amount))}`;
}
