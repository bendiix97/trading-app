// Holt für die PbD-Strategie BTC-Kerzen von Kraken Futures (PF_XBTUSD): 1 Minute für das Volumenprofil, 15 Minuten zur Kontrolle.
// Von Hand: NODE_USE_ENV_PROXY=1 node scripts/pbd-daten.mjs [letzter Tag, z. B. 2026-12-25]   Ergebnis: daten/pbd/<Jahr>.json (nicht Teil der App)
// Gespeichert werden je Tag die 15-Minuten-Kerzen aus den Minuten und die Stufen von POC, VAH und VAL bei 30, 50 und 100 Stufen.
import { writeFile } from 'node:fs/promises';
import { profile, valueArea } from '../src/pbd.ts';
const DAY = 86400, FIRST = Date.UTC(2022, 11, 31) / 1000, LAST = Date.parse(`${process.argv[2] ?? new Date(Date.now() - DAY * 1000).toISOString().slice(0, 10)}T00:00:00Z`) / 1000;
if (!(LAST >= FIRST) || (LAST + DAY) * 1000 > Date.now()) throw new Error('Der letzte Tag muss vorbei sein');
async function load(name, step, from, to) {
  for (let k = 0; ; k++) try {
    const r = await fetch(`https://futures.kraken.com/api/charts/v1/trade/PF_XBTUSD/${name}?from=${from}&to=${to - 1}`, { signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`Status ${r.status}`);
    const { candles, more_candles } = await r.json();
    if (more_candles) throw new Error('Antwort unvollständig');
    return candles.map((c) => ({ t: c.time / 1000, o: +c.open, h: +c.high, l: +c.low, c: +c.close, v: +c.volume })).filter((b) => b.t >= from && b.t < to && b.t % step === 0);
  } catch (e) { if (k > 5) throw e; await new Promise((ok) => setTimeout(ok, 1500 * (k + 1))); }
}
const pool = async (list, work) => { const todo = [...list]; await Promise.all(Array.from({ length: 6 }, async () => { while (todo.length) await work(todo.shift()); })); };
const check = new Map(), days = new Map(), report = { minutes: 0, empty: 0, different: 0, gaps: {} };
const times = (step) => Array.from({ length: Math.ceil((LAST + DAY - FIRST) / step) }, (_, i) => FIRST + i * step);
await pool(times(15 * DAY), async (t) => { for (const b of await load('15m', 900, t, Math.min(t + 15 * DAY, LAST + DAY))) check.set(b.t, b); });
await pool(times(DAY), async (t) => {
  const m = [...new Map((await load('1m', 60, t, t + DAY)).map((b) => [b.t, b])).values()].sort((a, b) => a.t - b.t);
  for (const b of m) if (!(b.l > 0 && b.l <= Math.min(b.o, b.c) && b.h >= Math.max(b.o, b.c) && b.v >= 0)) throw new Error(`Unmögliche Kerze ${b.t}`);
  report.minutes += m.length; report.empty += m.filter((b) => !b.v).length;
  if (m.length < 1440) report.gaps[new Date(t * 1000).toISOString().slice(0, 10)] = 1440 - m.length;
  const bars = [];
  for (let s = t; s < t + DAY; s += 900) {
    const x = m.filter((b) => b.t >= s && b.t < s + 900), q = check.get(s);
    if (!x.length) { bars.push(null); continue; }
    const b = { t: s, o: x[0].o, h: Math.max(...x.map((y) => y.h)), l: Math.min(...x.map((y) => y.l)), c: x.at(-1).c, v: x.reduce((a, y) => a + y.v, 0) };
    if (!q || ['o', 'h', 'l', 'c'].some((k) => q[k] !== b[k]) || Math.abs(q.v - b.v) > 1e-3) report.different++;
    bars.push(b);
  }
  days.set(t, { t, missing: 1440 - m.length, areas: m.length ? Object.fromEntries([30, 50, 100].map((n) => [n, valueArea(profile(m, n))])) : null, bars });
});
const years = new Map();
for (const t of times(DAY)) {
  const d = days.get(t), y = new Date((t === FIRST ? t + DAY : t) * 1000).getUTCFullYear(); // Der 31.12.2022 dient nur als Vortag
  // Kerzen: Eröffnung, Hoch, Tief, Schluss, Volumen (auf 0,0001)
  years.set(y, [...(years.get(y) ?? []), { t, missing: d.missing, areas: d.areas, bars: d.bars.map((b) => b && [b.o, b.h, b.l, b.c, Math.round(b.v * 1e4) / 1e4]) }]);
}
for (const [y, list] of years) await writeFile(new URL(`../daten/pbd/${y}.json`, import.meta.url), `[\n${list.map((d) => JSON.stringify(d)).join(',\n')}\n]\n`);
console.log(days.size, 'Tage', JSON.stringify(report));
