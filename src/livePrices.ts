// Live-Kurse für „Markt“ über Krakens öffentlichen WebSocket. Läuft nur, solange „Markt“ sichtbar ist. Fällt er aus, übernimmt der normale Abruf (store.ts).
import { pairOf, type Currency } from './coins';

export interface Pair { btc: number; eth: number }
const COINS = ['btc', 'eth'] as const;
const SILENT = 10_000; // Kraken meldet sich jede Sekunde. So lange still heißt: Verbindung weg.

/** Liest letzte Kurse aus einer Meldung. Fremde Paare und unmögliche Werte fallen weg. */
export function readPrices(x: unknown, cur: Currency): Partial<Pair> {
  const m = x as { channel?: unknown; data?: unknown } | null, out: Partial<Pair> = {};
  if (m?.channel !== 'ticker' || !Array.isArray(m.data)) return out;
  for (const d of m.data as ({ symbol?: unknown; last?: unknown } | null)[]) {
    const coin = COINS.find((c) => pairOf(c, cur).label === d?.symbol), last = d?.last;
    if (coin && typeof last === 'number' && Number.isFinite(last) && last > 0) out[coin] = last;
  }
  return out;
}

/** onSecond kommt jede Sekunde. prices: null, wenn seit der letzten Sekunde nichts von Kraken kam. time: letzte Meldung, bis dahin gilt der Kurs. */
export function openPrices(cur: Currency, onSecond: (prices: Pair | null, time: number) => void): () => void {
  let socket: WebSocket | null = null, prices: Partial<Pair> = {}, heard = 0, told = 0, opened = 0;
  function connect(): void {
    const before = socket;
    socket = null;
    before?.close();
    prices = {}; // erst wieder zeigen, wenn die neue Verbindung beide Kurse geliefert hat
    opened = heard = Date.now();
    let ws: WebSocket;
    try { ws = new WebSocket('wss://ws.kraken.com/v2'); } catch { return; }
    socket = ws;
    ws.onopen = () => ws.send(JSON.stringify({ method: 'subscribe', params: { channel: 'ticker', symbol: COINS.map((c) => pairOf(c, cur).label), event_trigger: 'trades', snapshot: true } }));
    ws.onmessage = (e) => {
      if (ws !== socket) return;
      let m: unknown;
      try { m = JSON.parse(String(e.data)); } catch { return; }
      heard = Date.now();
      Object.assign(prices, readPrices(m, cur));
    };
    ws.onclose = () => { if (ws === socket) { socket = null; prices = {}; } };
  }
  const timer = setInterval(() => {
    const now = Date.now();
    if ((!socket || now - heard > SILENT) && now - opened > SILENT) connect();
    if (prices.btc === undefined || prices.eth === undefined || heard === told) return onSecond(null, heard);
    told = heard;
    onSecond({ btc: prices.btc, eth: prices.eth }, heard);
  }, 1000);
  connect();
  return () => { clearInterval(timer); const s = socket; socket = null; s?.close(); };
}
