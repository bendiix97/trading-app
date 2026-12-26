const nf = (min: number, max = min) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: min, maximumFractionDigits: max });
export const DASH = '–';
export const eur = (n: number, digits = 2) => `${nf(digits).format(n)} €`;
export const usd = (n: number, digits = 2) => `${nf(digits).format(n)} $`;
export const moneyIn = (cur: 'eur' | 'usd') => (cur === 'usd' ? usd : eur);
export const dec = (n: number, digits = 2, min = digits) => nf(min, digits).format(n);
export const signedPct = (n: number) => `${n > 0 ? '▲ +' : n < 0 ? '▼ −' : ''}${nf(2).format(Math.abs(n))} %`;
export const bigUsd = (n: number) => (n >= 1e12 ? `${nf(2).format(n / 1e12)} Bio. $` : `${nf(1).format(n / 1e9)} Mrd. $`);

const tf = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const df = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit' });
/** Uhrzeit in deutscher Zeit, an anderen Tagen mit Datum. */
export const clock = (t: number, now: number) => `${df.format(t) === df.format(now) ? '' : `${df.format(t)} `}${tf.format(t)} Uhr`;
export function age(t: number, now: number): string {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'gerade eben';
  if (s < 3600) return `vor ${Math.floor(s / 60)} Min.`;
  if (s < 172800) return `vor ${Math.floor(s / 3600)} Std.`;
  return `vor ${Math.floor(s / 86400)} Tagen`;
}
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
