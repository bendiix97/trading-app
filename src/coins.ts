// Die Coins für die Signale. Alles, was sich je Coin unterscheidet, steht nur hier.
export type Coin = 'btc' | 'eth' | 'sol';
export type Currency = 'eur' | 'usd';
export interface CoinInfo {
  name: string; symbol: string; icon: string;
  base: string; keys: Record<Currency, string>; // Kürzel im Abruf und Namen in Krakens Antwort
  future: string; digits: number; tick: number; // Nachkommastellen im Text und bei Kraken-Orders
  openFee: number; // höchster Zuschlag beim Eröffnen mit Margin in Prozent (Kraken-Gebührenseite, Stand 26.12.2026)
  fundingLow: number; fundingHigh: number; // Prozent je Stunde: 5 % der Stunden im letzten Jahr lagen darunter bzw. darüber (Kraken, bis 26.12.2026)
}
export const COINS: Record<Coin, CoinInfo> = {
  btc: { name: 'Bitcoin', symbol: 'BTC', icon: '₿', base: 'XBT', keys: { eur: 'XXBTZEUR', usd: 'XXBTZUSD' }, future: 'PF_XBTUSD', digits: 0, tick: 1, openFee: 0.02, fundingLow: -0.001, fundingHigh: 0.002 },
  eth: { name: 'Ethereum', symbol: 'ETH', icon: 'Ξ', base: 'ETH', keys: { eur: 'XETHZEUR', usd: 'XETHZUSD' }, future: 'PF_ETHUSD', digits: 2, tick: 2, openFee: 0.04, fundingLow: -0.0012, fundingHigh: 0.0021 },
  sol: { name: 'Solana', symbol: 'SOL', icon: '◎', base: 'SOL', keys: { eur: 'SOLEUR', usd: 'SOLUSD' }, future: 'PF_SOLUSD', digits: 2, tick: 2, openFee: 0.04, fundingLow: -0.0032, fundingHigh: 0.0032 },
};
/** Handelspaar bei Kraken: query für den Abruf, key in der Antwort, label für die Anzeige. */
export const pairOf = (c: Coin, cur: Currency) => ({ query: `${COINS[c].base}${cur.toUpperCase()}`, key: COINS[c].keys[cur], label: `${COINS[c].symbol}/${cur.toUpperCase()}` });
