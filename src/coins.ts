// Die Coins für die Signale. Alles, was sich je Coin unterscheidet, steht nur hier.
export type Coin = 'btc' | 'eth' | 'sol';
export interface CoinInfo {
  name: string; symbol: string; icon: string;
  pair: string; key: string; // Handelspaar im Abruf und Name in Krakens Antwort
  future: string; digits: number; tick: number; // Nachkommastellen im Text und bei Kraken-Orders
  openFee: number; // höchster Zuschlag beim Eröffnen mit Margin in Prozent (Kraken-Gebührenseite, Stand 26.12.2026)
  fundingLow: number; fundingHigh: number; // Prozent je Stunde: 5 % der Stunden im letzten Jahr lagen darunter bzw. darüber (Kraken, bis 26.12.2026)
}
export const COINS: Record<Coin, CoinInfo> = {
  btc: { name: 'Bitcoin', symbol: 'BTC', icon: '₿', pair: 'XBTEUR', key: 'XXBTZEUR', future: 'PF_XBTUSD', digits: 0, tick: 1, openFee: 0.02, fundingLow: -0.001, fundingHigh: 0.002 },
  eth: { name: 'Ethereum', symbol: 'ETH', icon: 'Ξ', pair: 'ETHEUR', key: 'XETHZEUR', future: 'PF_ETHUSD', digits: 2, tick: 2, openFee: 0.04, fundingLow: -0.0012, fundingHigh: 0.0021 },
  sol: { name: 'Solana', symbol: 'SOL', icon: '◎', pair: 'SOLEUR', key: 'SOLEUR', future: 'PF_SOLUSD', digits: 2, tick: 2, openFee: 0.04, fundingLow: -0.0032, fundingHigh: 0.0032 },
};
