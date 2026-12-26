// Backtest der festen PbD-Regeln (src/pbd.ts) auf daten/pbd/.   node scripts/pbd-backtest.mjs [Gebühr je Seite in %, sonst 0.05]
import { readFile } from 'node:fs/promises';
import { berlinHours, FEE, LEVELS, linesOf, playDay, rOf, SETUPS, stats, STEP, wholeDay } from '../src/pbd.ts';
const fee = process.argv[2] === undefined ? FEE : Number(process.argv[2]);
if (!(fee >= 0)) throw new Error('Gebühr ist keine Zahl');
const days = [];
for (const y of [2023, 2024, 2025, 2026]) for (const d of JSON.parse(await readFile(new URL(`../daten/pbd/${y}.json`, import.meta.url), 'utf8'))) {
  days.push({ ...d, whole: d.bars.every(Boolean), bars: d.bars.map((b, i) => b && { t: d.t + i * STEP, o: b[0], h: b[1], l: b[2], c: b[3], v: b[4] }) });
}
const FAILS = ['Form', 'VAL/VAH', 'D vorbei', 'Uhrzeit', 'Volumen', '1,5-Regel', '2 je Rand', 'Position offen'];
const f = (n) => (n < 0 ? '−' : '+') + Math.abs(n).toFixed(2).replace('.', ',');
export function run(levels, hours) {
  const trades = [], signals = [], forms = {}, skipped = [];
  for (let i = 1; i < days.length; i++) {
    const p = days[i - 1], d = days[i], date = new Date(d.t * 1000).toISOString().slice(0, 10);
    if (!p.whole || !d.whole) { skipped.push(date); continue; } // Lücke: Tag wird ausgelassen
    const l = linesOf(p.bars[0].o, Math.max(...p.bars.map((b) => b.h)), Math.min(...p.bars.map((b) => b.l)), p.areas[levels], levels);
    forms[l.form] = (forms[l.form] ?? 0) + 1;
    const r = playDay(l, p.bars, d.bars, hours(d.t));
    if (r.open) throw new Error(`${date}: Position nicht geschlossen`);
    signals.push(...r.signals);
    trades.push(...r.trades.map((t) => ({ ...t, date, year: date.slice(0, 4), r: rOf(t, fee), gross: rOf(t, 0) })));
  }
  return { trades, signals, forms, skipped };
}
const line = (name, list) => { const s = stats(list.map((t) => t.r)), g = stats(list.map((t) => t.gross)); return { name, Anzahl: s.n, Treffer: s.n ? `${Math.round((s.wins / s.n) * 100)} %` : '–', Schnitt: s.n ? f(s.mean) : '–', Summe: s.n ? f(s.sum) : '–', Rückgang: s.drawdown.toFixed(2), 'Bereich 95 %': s.error === null ? '–' : `${f(s.mean - 1.96 * s.error)} bis ${f(s.mean + 1.96 * s.error)}`, 'Summe ohne Gebühr': s.n ? f(g.sum) : '–' }; };
for (const [title, hours] of [['Variante 1: Einstieg 17 bis 23 Uhr', (t) => berlinHours(t)], ['Variante 2: ganzer UTC-Tag', wholeDay]]) for (const levels of [LEVELS, 30, 100]) {
  const { trades, signals, forms, skipped } = run(levels, hours);
  console.log(`\n=== ${title}, ${levels} Stufen, Gebühr ${fee} % je Seite. Formen ${JSON.stringify(forms)}, ausgelassen ${skipped.length} ${skipped.join()}`);
  console.table([line('Gesamt', trades), ...SETUPS.map((s) => line(s, trades.filter((t) => t.setup === s))), ...['2023', '2024', '2025', '2026'].map((y) => line(y, trades.filter((t) => t.year === y)))]);
  console.log('Ausstieg', JSON.stringify(Object.fromEntries(['stop', 'target', 'time'].map((h) => [h, trades.filter((t) => t.how === h).length]))), 'Stop-Abstand Mitte', (() => { const x = trades.map((t) => Math.abs(t.stop / t.entry - 1) * 100).sort((a, b) => a - b); return x[x.length >> 1]?.toFixed(2); })(), '%');
  console.table(SETUPS.map((s) => { const x = signals.filter((q) => q.setup === s); return { Setup: s, Muster: x.length, ...Object.fromEntries(FAILS.map((k) => [k, x.filter((q) => q.fail === k).length])), Trades: x.filter((q) => !q.fail).length }; }));
}
