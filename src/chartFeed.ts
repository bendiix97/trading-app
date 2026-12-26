// Kerzen für den Chart: erst die letzten 720 per Abruf, danach live über Krakens öffentlichen WebSocket.
import { pairOf, type Coin, type Currency } from './coins';
import { append, readLive, toCandle, type Candle } from './chartTools';
import { fetchJson, parsers } from './sources';

export interface FeedState { live: boolean; failed: boolean; time: number | null } // time: letzter sicherer Stand
interface Options { coin: Coin; currency: Currency; minutes: number; last: () => number | undefined; onAll: (list: Candle[]) => void; onNew: (list: Candle[]) => void; onState: (s: FeedState) => void }
const SILENT = 10_000; // Kraken meldet sich jede Sekunde. So lange still heißt: Verbindung weg.
const POLL = 10_000;

export function openFeed(o: Options): () => void {
  const pair = pairOf(o.coin, o.currency);
  let closed = false, loading = false, failed = false, time: number | null = null;
  let socket: WebSocket | null = null, joined = false, heard = 0, opened = 0, pulled = 0;
  let waiting: Candle[] = []; // Live-Kerzen, die während eines Abrufs kommen
  const live = () => joined && Date.now() - heard < SILENT;
  const tell = () => { if (!closed) o.onState({ live: live() && o.last() !== undefined, failed, time }); };

  function add(list: Candle[]): void {
    const next = append(o.last(), list, o.minutes);
    if (next) o.onNew(next); else if (Date.now() - pulled > 2000) void pull();
  }
  async function pull(): Promise<void> {
    if (loading || closed) return;
    loading = true;
    pulled = Date.now();
    waiting = [];
    try {
      const all = parsers.bars(o.coin, o.currency)(await fetchJson(`https://api.kraken.com/0/public/OHLC?pair=${pair.query}&interval=${o.minutes}`)).map(toCandle);
      if (closed) return;
      if (!all.length) throw new Error('Keine Kerzen');
      const next = append(o.last(), all, o.minutes);
      if (next?.length) o.onNew(next); else o.onAll(all);
      const newer = append(o.last(), waiting, o.minutes);
      if (newer) o.onNew(newer);
      failed = false;
      time = Date.now();
    } catch (e) {
      console.warn('Chart', e);
      failed = true;
    }
    loading = false;
    tell();
  }
  function connect(): void {
    socket?.close();
    joined = false;
    opened = Date.now();
    let ws: WebSocket;
    try { ws = new WebSocket('wss://ws.kraken.com/v2'); } catch { return; }
    socket = ws;
    ws.onopen = () => ws.send(JSON.stringify({ method: 'subscribe', params: { channel: 'ohlc', symbol: [pair.label], interval: o.minutes, snapshot: false } }));
    ws.onmessage = (e) => {
      if (closed || ws !== socket) return;
      let m: { method?: string; success?: boolean };
      try { m = JSON.parse(String(e.data)); } catch { return; }
      heard = Date.now();
      if (m.method === 'subscribe') {
        joined = m.success === true;
        if (joined) void pull(); // was zwischen Abruf und Verbindung passiert ist
        return tell();
      }
      if (!joined) return;
      time = heard;
      const list = readLive(m, pair.label, o.minutes);
      if (!list.length) return;
      if (loading) waiting.push(...list); else add(list);
    };
    ws.onclose = () => { if (ws === socket) { joined = false; tell(); } };
  }
  function tick(): void {
    const now = Date.now();
    if (!live()) {
      if (now - opened > SILENT) connect();
      if (now - pulled > POLL) void pull();
    }
    tell();
  }
  const timer = setInterval(tick, 2000);
  void pull();
  connect();
  return () => { closed = true; clearInterval(timer); const s = socket; socket = null; s?.close(); };
}
