// Footprint: wie viel je Preisstufe aktiv verkauft und gekauft wurde, aus einzelnen Trades von Krakens Spotmarkt. Kein Zugriff auf Anzeige oder Netz.
export const QUARTER = 900_000, SHOWN = 3, MAX_ROWS = 6;
const FINE = 5; // feinste gespeicherte Preisstufe, alle Stufen unten sind Vielfache davon
const STEPS = [10, 20, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 2500, 5000, 10_000, 20_000];

export interface Trade { id: number; at: number; price: number; size: number; buy: boolean } // buy: der aktive Teil hat gekauft
/** Krakens Antwort auf „Trades“. last: Stelle für den nächsten Abruf (der letzte Trade kommt dann noch einmal). */
export function parseTrades(x: unknown): { trades: Trade[]; last: string } {
  const j = x as { error?: unknown[]; result?: Record<string, unknown> } | null, fail = () => new Error('Trades: unerwarteter Aufbau');
  if (!j || !Array.isArray(j.error) || j.error.length || !j.result || typeof j.result.last !== 'string' || !/^\d+$/.test(j.result.last)) throw fail();
  const lists = Object.entries(j.result).filter(([k]) => k !== 'last');
  if (lists.length !== 1 || !Array.isArray(lists[0]![1])) throw fail();
  const trades = (lists[0]![1] as unknown[][]).map((r): Trade => {
    const t = { id: r?.[6] as number, at: (r?.[2] as number) * 1000, price: Number(r?.[0]), size: Number(r?.[1]), buy: r?.[3] === 'b' };
    if (!Number.isInteger(t.id) || ![t.at, t.price, t.size].every((n) => Number.isFinite(n) && n > 0) || (r[3] !== 'b' && r[3] !== 's')) throw fail();
    return t;
  });
  return { trades, last: j.result.last };
}

/** Je Kerze (Beginn in ms) und feiner Preisstufe: verkauft, gekauft. */
export type Cells = Map<number, Map<number, [number, number]>>;
export const firstCandle = (now: number) => Math.floor(now / QUARTER) * QUARTER - (SHOWN - 1) * QUARTER;
/** Zählt neue Trades dazu, jeden nur einmal. Gibt die höchste gesehene Nummer zurück. */
export function addTrades(cells: Cells, trades: Trade[], lastId: number, from: number): number {
  for (const t of trades) {
    if (t.id <= lastId) continue;
    lastId = t.id;
    if (t.at < from) continue;
    const c = Math.floor(t.at / QUARTER) * QUARTER, p = Math.floor(t.price / FINE) * FINE;
    const candle = cells.get(c) ?? cells.set(c, new Map()).get(c)!, cell = candle.get(p) ?? candle.set(p, [0, 0]).get(p)!;
    cell[t.buy ? 1 : 0] += t.size;
  }
  return lastId;
}

export interface Column { start: number; cells: Map<number, [number, number]>; top: number | null; delta: number } // top: Stufe mit dem meisten Volumen
export interface Table { step: number; levels: number[]; columns: Column[] }
/** Die letzten drei Kerzen in höchstens sechs Zeilen. Die Stufe ist die kleinste, mit der das passt. */
export function table(cells: Cells, now: number): Table {
  const starts = Array.from({ length: SHOWN }, (_, i) => firstCandle(now) + i * QUARTER), all = starts.flatMap((s) => [...(cells.get(s)?.keys() ?? [])]);
  const high = Math.max(...all), low = Math.min(...all), rows = (s: number) => Math.floor(high / s) - Math.floor(low / s) + 1;
  const step = all.length ? STEPS.find((s) => rows(s) <= MAX_ROWS) ?? STEPS.at(-1)! : STEPS[0]!;
  const levels = all.length ? Array.from({ length: rows(step) }, (_, i) => (Math.floor(high / step) - i) * step) : [];
  return {
    step, levels, columns: starts.map((start) => {
      const out = new Map<number, [number, number]>();
      for (const [p, [sold, bought]] of cells.get(start) ?? []) { const k = Math.floor(p / step) * step, c = out.get(k) ?? out.set(k, [0, 0]).get(k)!; c[0] += sold; c[1] += bought; }
      const list = [...out].sort((a, b) => b[0] - a[0]), most = Math.max(...list.map(([, c]) => c[0] + c[1]));
      return { start, cells: out, top: list.find(([, c]) => c[0] + c[1] === most)?.[0] ?? null, delta: list.reduce((s, [, c]) => s + c[1] - c[0], 0) };
    }),
  };
}
