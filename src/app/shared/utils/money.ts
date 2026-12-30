const formatters = new Map<string, Intl.NumberFormat>();

function formatterFor(currency: string, decimals: number): Intl.NumberFormat | null {
  const key = `${currency}:${decimals}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    } catch {
      return null;
    }
    formatters.set(key, formatter);
  }
  return formatter;
}

/**
 * Every amount of money the same way: the currency and two decimals, whatever
 * precision the API sent. Hourly prices ask for four.
 */
export function formatMoney(
  value: number | string | null | undefined,
  currency = 'EUR',
  decimals = 2,
): string {
  if (value === null || value === undefined || value === '') return '—';
  const amount = typeof value === 'number' ? value : Number.parseFloat(value);
  if (!Number.isFinite(amount)) return '—';
  return (
    formatterFor(currency, decimals)?.format(amount) ?? `${amount.toFixed(decimals)} ${currency}`
  );
}

/** A monthly amount, as prices are quoted in the catalogue. */
export function formatMonthly(value: number | string | null | undefined, currency = 'EUR'): string {
  const money = formatMoney(value, currency);
  return money === '—' ? money : `${money}/mo`;
}

/** The sign beside a field where an amount is typed. */
export function currencySign(currency = 'EUR'): string {
  const parts = formatterFor(currency, 2)?.formatToParts(0);
  return parts?.find((part) => part.type === 'currency')?.value ?? currency;
}

export interface CurrencyAmount {
  currency?: string;
  amount: number;
}

/** One sum for each currency, euros first: amounts of different currencies are never added. */
export function sumByCurrency(amounts: CurrencyAmount[]): Required<CurrencyAmount>[] {
  const sums = new Map<string, number>();
  for (const { currency = 'EUR', amount } of amounts) {
    sums.set(currency, (sums.get(currency) ?? 0) + amount);
  }
  return [...sums]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => Number(b.currency === 'EUR') - Number(a.currency === 'EUR'));
}
