// Live-Kurse über Krakens öffentliche WebSockets: für „Markt“ und für offene Trades im Journal. Läuft nur, solange der Bereich sichtbar ist. Fällt er aus, übernimmt der normale Abruf (store.ts, watch.ts).
import { pairOf, type Currency } from './coins';
import type { Prices as Coins } from './sources';

type Prices = Record<string, number>; // Handelspaar wie „BTC/USD“ oder Kontrakt wie „PF_XBTUSD“ und letzter Kurs
const SILENT = 10_000; // Kraken meldet sich jede Sekunde. So lange still heißt: Verbindung weg.

/** Liest letzte Kurse aus einer Meldung. Fremde Paare und unmögliche Werte fallen weg. */
export function readPrices(x: unknown, labels: string[]): Prices {
  const m = x as { channel?: unknown; data?: unknown } | null, out: Prices = {};
  if (m?.channel !== 'ticker' || !Array.isArray(m.data)) return out;
  for (const d of m.data as ({ symbol?: unknown; last?: unknown } | null)[]) {
    const label = labels.find((l) => l === d?.symbol), last = d?.last;
    if (label && typeof last === 'number' && Number.isFinite(last) && last > 0) out[label] = last;
  }
  return out;
}

/** Dasselbe für Kraken Futures: eine Meldung je Kontrakt. */
export function readPerps(x: unknown, labels: string[]): Prices {
  const m = x as { feed?: unknown; product_id?: unknown; last?: unknown } | null, label = labels.find((l) => l === m?.product_id), last = m?.last;
  return m?.feed === 'ticker' && label && typeof last === 'number' && Number.isFinite(last) && last > 0 ? { [label]: last } : {};
}
interface Feed { url: string; hello: (labels: string[]) => object[]; read: (x: unknown, labels: string[]) => Prices }
export const SPOT: Feed = { url: 'wss://ws.kraken.com/v2', read: readPrices, hello: (symbol) => [{ method: 'subscribe', params: { channel: 'ticker', symbol, event_trigger: 'trades', snapshot: true } }] };
export const PERPS: Feed = { url: 'wss://futures.kraken.com/ws/v1', read: readPerps, hello: (product_ids) => [{ event: 'subscribe', feed: 'heartbeat' }, { event: 'subscribe', feed: 'ticker', product_ids }] };

/** onSecond kommt jede Sekunde. prices: alle Paare, oder null, wenn seit der letzten Sekunde nichts von Kraken kam. time: letzte Meldung, bis dahin gilt der Kurs. */
export function openTickers(feed: Feed, labels: string[], onSecond: (prices: Prices | null, time: number) => void): () => void {
  let socket: WebSocket | null = null, prices: Prices = {}, heard = 0, told = 0, opened = 0;
  function connect(): void {
    const before = socket;
    socket = null;
    before?.close();
    prices = {}; // erst wieder zeigen, wenn die neue Verbindung alle Kurse geliefert hat
    opened = heard = Date.now();
    let ws: WebSocket;
    try { ws = new WebSocket(feed.url); } catch { return; }
    socket = ws;
    ws.onopen = () => feed.hello(labels).forEach((x) => ws.send(JSON.stringify(x)));
    ws.onmessage = (e) => {
      if (ws !== socket) return;
      let m: unknown;
      try { m = JSON.parse(String(e.data)); } catch { return; }
      heard = Date.now();
      Object.assign(prices, feed.read(m, labels));
    };
    ws.onclose = () => { if (ws === socket) { socket = null; prices = {}; } };
  }
  const timer = setInterval(() => {
    const now = Date.now();
    if ((!socket || now - heard > SILENT) && now - opened > SILENT) connect();
    if (labels.some((l) => prices[l] === undefined) || heard === told) return onSecond(null, heard);
    told = heard;
    onSecond({ ...prices }, heard);
  }, 1000);
  connect();
  return () => { clearInterval(timer); const s = socket; socket = null; s?.close(); };
}
export function openPrices(cur: Currency, onSecond: (prices: Coins | null, time: number) => void): () => void {
  const btc = pairOf('btc', cur).label, eth = pairOf('eth', cur).label, sol = pairOf('sol', cur).label;
  return openTickers(SPOT, [btc, eth, sol], (p, time) => onSecond(p && { btc: p[btc]!, eth: p[eth]!, sol: p[sol]! }, time));
}
