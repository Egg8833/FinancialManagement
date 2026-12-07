export function formatCurrency(amount: number, showValues: boolean, currency: string = 'TWD'): string {
  if (!showValues) return '****';
  
  const formatted = Math.round(amount).toLocaleString('en-US');
  
  if (currency === 'USD') return `$${formatted}`;
  if (currency === 'TWD') return `NT$ ${formatted}`;
  return formatted;
}

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}
