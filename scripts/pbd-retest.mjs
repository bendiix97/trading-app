// Backtest genau einer Zusatzregel zur PbD-Strategie: Retest nach gescheitertem b (Long am VAH) oder P (Short am VAL). Nicht Teil der App.
// node scripts/pbd-retest.mjs   Regeln in SPEC.md. Nicht ändern und nicht optimieren.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { BEFORE, berlinHours, FEE, LEVELS, linesOf, PAD, RATIO, rOf, settle, stats, STEP, VOLUME, wholeDay } from '../src/pbd.ts';

/** Ein Tag. l: Linien vom Vortag, before: dessen Kerzen (nur für das Durchschnittsvolumen). events: was aus jedem Ausbruch wurde. */
export function playRetest(l, before, day, hours) {
  const trades = [], events = [], known = before.slice(-BEFORE - 1), offset = known.length;
  if (l.form !== 'b' && l.form !== 'P') return { trades, events };
  const long = l.form === 'b', sign = long ? 1 : -1, edge = long ? l.vah : l.val, target = long ? l.high : l.low;
  let pos = null, beyond = 0, idea = null; // idea: Ausbruch, der auf den Retest wartet
  for (let i = 0; i < day.length; i++) {
    const b = day[i], end = b.t + STEP;
    known.push(b);
    if (pos) { const t = settle(pos, b, i, end >= hours.to); if (t) { trades.push(t); pos = null; } }
    const past = (b.c - edge) * sign; // über 0: Schluss jenseits der Linie
    if (idea) {
      const touched = long ? b.l <= edge : b.h >= edge;
      if (past < 0) { events.push({ ...idea, i, end: 'verfallen' }); idea = null; }
      else if (touched && past > 0) { // der erste Retest, danach ist die Idee verbraucht
        const stop = long ? b.l * (1 - PAD) : b.h * (1 + PAD), risk = (b.c - stop) * sign, way = (target - b.c) * sign;
        const why = end < hours.from || end >= hours.to ? 'Uhrzeit' : way < RATIO * risk ? '1,5-Regel' : pos ? 'Position offen' : 'Trade';
        events.push({ ...idea, i, end: why });
        if (why === 'Trade') pos = { i, side: long ? 'long' : 'short', entry: b.c, stop, target, from: idea.from };
        idea = null;
      }
    }
    beyond = past > 0 ? beyond + 1 : 0;
    const loud = () => [offset + i, offset + i - 1].some((k) => k >= BEFORE && known[k].v >= (VOLUME * known.slice(k - BEFORE, k).reduce((s, x) => s + x.v, 0)) / BEFORE);
    if (beyond === 2 && loud()) idea = { from: i };
  }
  if (idea) events.push({ ...idea, i: day.length - 1, end: 'kein Retest' });
  if (pos) throw new Error('Position nicht geschlossen');
  return { trades, events };
}

export async function load() {
  const days = [];
  for (const y of [2023, 2024, 2025, 2026]) for (const d of JSON.parse(await readFile(new URL(`../daten/pbd/${y}.json`, import.meta.url), 'utf8'))) days.push({ ...d, whole: d.bars.every(Boolean), bars: d.bars.map((b, i) => b && { t: d.t + i * STEP, o: b[0], h: b[1], l: b[2], c: b[3], v: b[4] }) });
  return days;
}
export function run(days, hours) {
  const trades = [], events = [];
  for (let i = 1; i < days.length; i++) {
    const p = days[i - 1], d = days[i];
    if (!p.whole || !d.whole) continue;
    const l = linesOf(p.bars[0].o, Math.max(...p.bars.map((b) => b.h)), Math.min(...p.bars.map((b) => b.l)), p.areas[LEVELS]), r = playRetest(l, p.bars, d.bars, hours(d.t)), date = new Date(d.t * 1000).toISOString().slice(0, 10);
    trades.push(...r.trades.map((t) => ({ ...t, date, net: rOf(t, FEE), gross: rOf(t, 0) })));
    events.push(...r.events.map((e) => ({ ...e, date })));
  }
  return { trades, events };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const days = await load(), f = (n) => n.toFixed(2);
  const row = (name, t) => { const n = stats(t.map((x) => x.net)), g = stats(t.map((x) => x.gross)); return { name, Trades: n.n, 'Summe ohne': f(g.sum), 'Schnitt ohne': f(g.mean), 'Summe mit': f(n.sum), 'Schnitt mit': f(n.mean), 'Gewinner ohne/mit': `${g.wins}/${n.wins}`, 'Bereich 95 % mit': n.error === null ? '–' : `${f(n.mean - 1.96 * n.error)} bis ${f(n.mean + 1.96 * n.error)}`, Rückgang: f(n.drawdown) }; };
  for (const [title, hours] of [['Variante 1: Einstieg 17 bis 23 Uhr', (t) => berlinHours(t)], ['Variante 2: ganzer UTC-Tag', wholeDay]]) {
    const { trades, events } = run(days, hours), part = (list, k) => list.filter((x) => (x.date < '2025') === (k === 0));
    console.log(`\n=== ${title}, ${LEVELS} Stufen, Gebühr ${FEE} % je Seite, ${days[1] && new Date(days[1].t * 1000).toISOString().slice(0, 10)} bis ${new Date(days.at(-1).t * 1000).toISOString().slice(0, 10)}`);
    console.table(['2023-2024', '2025-2026'].flatMap((n, k) => { const t = part(trades, k); return [row(n, t), row(`${n} Long`, t.filter((x) => x.side === 'long')), row(`${n} Short`, t.filter((x) => x.side === 'short'))]; }));
    console.table(['2023-2024', '2025-2026'].map((n, k) => { const e = part(events, k), t = part(trades, k), c = (w) => e.filter((x) => x.end === w).length; return { name: n, Ausbrüche: e.length, ...Object.fromEntries(['verfallen', 'kein Retest', 'Uhrzeit', '1,5-Regel', 'Position offen', 'Trade'].map((w) => [w, c(w)])), 'Stop/Ziel/Zeit': ['stop', 'target', 'time'].map((h) => t.filter((x) => x.how === h).length).join('/'), 'Stop-Abstand Mitte %': (() => { const x = t.map((q) => Math.abs(q.stop / q.entry - 1) * 100).sort((a, b) => a - b); return x[x.length >> 1]?.toFixed(2); })() }; }));
  }
}
