// Laufende Kerze von Kraken Futures über den öffentlichen WebSocket: 15 Minuten für „Linien von gestern“, 1 Tag für „Trendfolge“ im Chart.
import type { Candle } from './chartTools';
import { PRODUCT, readFuture } from './linien';

const SILENT = 10_000; // Der Herzschlag kommt jede Sekunde. So lange still heißt: Verbindung weg.
const STEPS = { '15m': 900_000, '1d': 86_400_000 };
export interface FuturesFeed { bars: () => Candle[]; live: () => boolean; time: () => number | null; close: () => void }

const all = new Map<string, Map<number, Candle>>(); // je Kontrakt und Zeiteinheit, bleibt beim Wechsel der App im Speicher, damit fertig gesehene Kerzen nicht verloren gehen

/** onChange kommt bei jeder neuen Kerze und alle zwei Sekunden. */
export function openFutures(onChange: () => void, product = PRODUCT, frame: keyof typeof STEPS = '15m'): FuturesFeed {
  const STEP = STEPS[frame], id = `${product} ${frame}`, kept = all.get(id) ?? new Map<number, Candle>();
  all.set(id, kept);
  let socket: WebSocket | null = null, heard = 0, opened = 0, joined = false, time: number | null = null, closed = false;
  const live = () => joined && Date.now() - heard < SILENT;
  /** Riss die Verbindung vor dem Kerzenschluss ab, fehlt der Rest der Kerze: weg damit statt halb zeigen. */
  function dropHalf(before: number): void {
    const last = Math.max(...kept.keys());
    if (last < before) kept.delete(last);
  }
  function connect(): void {
    const old = socket;
    socket = null;
    old?.close();
    joined = false;
    opened = Date.now();
    let ws: WebSocket;
    try { ws = new WebSocket('wss://futures.kraken.com/ws/v1'); } catch { return; }
    socket = ws;
    ws.onopen = () => { ws.send(JSON.stringify({ event: 'subscribe', feed: `candles_trade_${frame}`, product_ids: [product] })); ws.send(JSON.stringify({ event: 'subscribe', feed: 'heartbeat' })); };
    ws.onmessage = (e) => {
      if (closed || ws !== socket) return;
      let m: unknown;
      try { m = JSON.parse(String(e.data)); } catch { return; }
      const now = Date.now(), quiet = now - heard >= SILENT;
      heard = now;
      const c = readFuture(m, product, frame);
      if (!c) return;
      if (!joined || quiet) dropHalf(c.timestamp);
      joined = true;
      time = now;
      kept.set(c.timestamp, c);
      onChange();
    };
    ws.onclose = () => { if (ws === socket) { joined = false; onChange(); } };
  }
  const timer = setInterval(() => {
    const now = Date.now();
    if (!live()) {
      if (now - opened > SILENT) connect();
      if (kept.size) dropHalf(Math.floor(now / STEP) * STEP);
    }
    onChange();
  }, 2000);
  if (kept.size) dropHalf(Math.floor(Date.now() / STEP) * STEP);
  connect();
  return { bars: () => [...kept.values()], live, time: () => time, close: () => { closed = true; clearInterval(timer); const s = socket; socket = null; s?.close(); } };
}
