// Letzter PbD-Test: A mit Filtern (Trend, Wochenform), B eine Stufe größer (Woche, 4 Stunden). Nicht Teil der App. Regeln am Ende von SPEC.md, nicht ändern.
// NODE_USE_ENV_PROXY=1 node scripts/pbd-letzter.mjs [Datei für alle Trades]   holt das echte Funding von Kraken, Kerzen aus daten/minuten und public/kerzen
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { berlinHours, DAY, linesOf, MAX_EDGE, playDay, profile, rOf, settle, STEP, valueArea, wholeDay } from '../src/pbd.ts';
import { random } from './pbd-hoeher.mjs';
import { FIRST, readMinutes } from './pbd-minuten.mjs';
import { archive } from './tageskerzen.mjs';
export const WEEK = 7 * DAY, HOURS4 = 4 * 3600, MONDAY = 4 * DAY; // MONDAY: 5.1.1970
const START = Date.UTC(2023, 0, 1) / 1000, END = Date.UTC(2026, 11, 27) / 1000, HALF = Date.UTC(2025, 0, 1) / 1000, RUNS = 10_000, TAIL = 0.0125;
export const weekOf = (t) => Math.floor((t - MONDAY) / WEEK) * WEEK + MONDAY;

/** Kerzen aus Minuten, from bis to */
export function barsOf(minutes, first, from, to, step) {
  const out = [];
  for (let t = from; t < to; t += step) {
    const a = ((t - first) / 60) * 5, b = a + (step / 60) * 5, x = { t, o: minutes[a], h: -Infinity, l: Infinity, c: minutes[b - 2], v: 0 };
    if (a < 0 || b > minutes.length) throw new Error('Minuten fehlen');
    for (let i = a; i < b; i += 5) { x.h = Math.max(x.h, minutes[i + 1]); x.l = Math.min(x.l, minutes[i + 2]); x.v += minutes[i + 4]; }
    if (!(x.l > 0)) throw new Error('Minute fehlt');
    out.push(x);
  }
  return out;
}
export function linesFor(minutes, first, from, to, levels) {
  const m = barsOf(minutes, first, from, to, 60);
  return linesOf(m[0].o, Math.max(...m.map((b) => b.h)), Math.min(...m.map((b) => b.l)), valueArea(profile(m, levels)), levels);
}
/** Signale, die alle eigenen Regeln erfüllen, jeweils mit dem Ausgang, falls sie gehandelt werden. bars: Kerzen für den Ausstieg, step: deren Länge, big: Länge der Signalkerze */
export function chances(signals, day, big, bars, step, to) {
  return signals.filter((s) => s.fail === null || s.fail === '2 je Rand' || s.fail === 'Position offen').map((s) => {
    const at = day[s.i].t + big;
    for (let i = (at - bars[0].t) / step; i < bars.length; i++) {
      const t = settle(s, bars[i], i, bars[i].t + step >= to);
      if (t) return { ...t, fail: null, at, until: bars[i].t + step };
    }
    throw new Error('Position nicht geschlossen');
  });
}
/** Eine Position gleichzeitig, höchstens 2 je Rand. Was keep ablehnt, fällt ganz weg. */
export function pick(list, keep = () => true) {
  const out = [], taken = { E: 0, F: 0 };
  let free = -Infinity;
  for (const c of list) {
    if (!keep(c) || (c.setup in taken && taken[c.setup] >= MAX_EDGE) || c.at < free) continue;
    out.push(c); free = c.until;
    if (c.setup in taken) taken[c.setup]++;
  }
  return out;
}
export const allows = { trend: (side, up) => (up === null ? false : side === (up ? 'long' : 'short')), week: (side, form) => form === 'D' || form === (side === 'long' ? 'P' : 'b') };

/** Funding in Dollar je Coin, positiv: gezahlt. Anteilig je Stunde, vor dem ersten echten Wert der Durchschnitt. */
export function funder(rates, end) {
  const map = new Map(rates.map((r) => [Date.parse(r.timestamp) / 1000, r])), own = rates.filter((r) => Date.parse(r.timestamp) / 1000 < end), first = Math.min(...map.keys());
  const mean = own.reduce((s, r) => s + r.relativeFundingRate, 0) / own.length;
  const cost = (t) => {
    let sum = 0, real = 0, holes = 0;
    for (let h = Math.floor(t.at / 3600) * 3600; h < t.until; h += 3600) {
      const part = (Math.min(t.until, h + 3600) - Math.max(t.at, h)) / 3600, r = map.get(h);
      if (r) real += part; else if (h >= first) holes++;
      sum += part * (r ? r.fundingRate : mean * t.entry);
    }
    return { funding: t.side === 'long' ? sum : -sum, real: real > 0, holes };
  };
  return { cost, mean, first };
}
export function sums(list, key = 'net') {
  let at = 0, top = 0, down = 0;
  for (const t of list) { at += t[key]; top = Math.max(top, at); down = Math.max(down, top - at); }
  return { n: list.length, sum: at, mean: list.length ? at / list.length : NaN, wins: list.filter((t) => t[key] > 0).length, down };
}
/** Bereich für den Schnitt aus ganzen Wochen, auch solchen ohne Trade */
export function range(list, weeks, rnd, runs = RUNS) {
  const by = new Map(weeks.map((w) => [w, [0, 0]]));
  for (const t of list) { const x = by.get(weekOf(t.at - 1)); x[0] += t.net; x[1]++; }
  const all = [...by.values()], means = [];
  for (let k = 0; k < runs; k++) { let s = 0, n = 0; for (let i = 0; i < all.length; i++) { const x = all[Math.floor(rnd() * all.length)]; s += x[0]; n += x[1]; } if (n) means.push(s / n); }
  means.sort((a, b) => a - b);
  return [means[Math.floor(means.length * TAIL)], means[Math.ceil(means.length * (1 - TAIL)) - 1]];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const minutes = await readMinutes();
  const r = await fetch('https://futures.kraken.com/derivatives/api/v3/historical-funding-rates?symbol=PF_XBTUSD');
  if (!r.ok) throw new Error(`Funding: Status ${r.status}`);
  const fund = funder((await r.json()).rates, END);
  const price = (list) => list.map((c) => { const f = fund.cost(c); return { ...c, ...f, gross: rOf(c, 0), net: rOf(c) - f.funding / Math.abs(c.entry - c.stop) }; });
  // Tageskerzen für die EMA200: Archiv bis September 2022, danach aus den Minuten
  const daily = [...(await archive('btc')).filter((d) => d.t < FIRST), ...barsOf(minutes, FIRST, FIRST, END, DAY)], up = new Map();
  daily.forEach((d, i) => { if (i && d.t - daily[i - 1].t !== DAY) throw new Error('Tag fehlt'); });
  let e = daily.slice(0, 200).reduce((s, d) => s + d.c, 0) / 200;
  for (const d of daily.slice(200)) { e += ((d.c - e) * 2) / 201; up.set(d.t, d.c === e ? null : d.c > e); }
  const weeks = [], form = new Map(), week = new Map();
  for (let w = weekOf(START); w < END; w += WEEK) { weeks.push(w); const l = linesFor(minutes, FIRST, w - WEEK, w, 100); week.set(w, l); form.set(w, l.form); } // Schlüssel: Woche, in der gehandelt wird
  // Test A
  const A = { ganz: [], abend: [] };
  for (let t = START; t < END; t += DAY) {
    const l = linesFor(minutes, FIRST, t - DAY, t, 50), before = barsOf(minutes, FIRST, t - DAY, t, STEP), day = barsOf(minutes, FIRST, t, t + DAY, STEP);
    for (const [name, h] of [['ganz', wholeDay(t)], ['abend', berlinHours(t)]]) {
      const p = playDay(l, before, day, h), list = price(chances(p.signals, day, STEP, day, STEP, h.to)).map((c) => ({ ...c, day: t, up: up.get(t - DAY), form: form.get(weekOf(t)) }));
      if (JSON.stringify(pick(list).map((c) => [c.i, c.out, c.price])) !== JSON.stringify(p.trades.map((c) => [c.i, c.out, c.price]))) throw new Error('Anders als playDay');
      A[name].push(list);
    }
  }
  const trend = (c) => allows.trend(c.side, c.up), wk = (c) => allows.week(c.side, c.form), rows = { 'ohne Filter': () => true, 'nur Trend': trend, 'nur Woche': wk, beide: (c) => trend(c) && wk(c) };
  const f = (x) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(2), day = (t) => new Date(t * 1000).toISOString().slice(0, 16);
  const row = (name, t) => { const n = sums(t), g = sums(t, 'gross'), best = [...t].sort((a, b) => b.net - a.net).slice(0, 3).reduce((s, x) => s + x.net, 0); return { name, n: n.n, 'Treffer vor/nach': `${((g.wins / n.n) * 100).toFixed(1)}/${((n.wins / n.n) * 100).toFixed(1)}`, 'Schnitt vor': f(g.mean), 'Summe vor': f(g.sum), 'Schnitt nach': f(n.mean), 'Summe nach': f(n.sum), 'Rückgang vor/nach': `${g.down.toFixed(2)}/${n.down.toFixed(2)}`, 'Stop %': (t.reduce((s, x) => s + Math.abs(x.stop / x.entry - 1), 0) / t.length * 100).toFixed(2), 'ohne 3 beste': f(n.sum - best), 'Funding R': f(-t.reduce((s, x) => s + x.funding / Math.abs(x.entry - x.stop), 0)), 'Funding echt': t.filter((x) => x.real).length }; };
  const halves = (name, t) => [row(name, t), row(`${name} 23-24`, t.filter((x) => x.at - 1 < HALF)), row(`${name} 25-26`, t.filter((x) => x.at - 1 >= HALF))];
  const verdict = (t, area, extra = true) => { const n = sums(t), a = sums(t.filter((x) => x.at - 1 < HALF)).sum, b = sums(t.filter((x) => x.at - 1 >= HALF)).sum, best = [...t].sort((x, y) => y.net - x.net).slice(0, 3).reduce((s, x) => s + x.net, 0); return { 'mindestens 100': n.n >= 100, 'beide Zeiträume': a > 0 && b > 0, 'Bereich über null': area[0] > 0, 'ohne drei beste': n.sum - best > 0, 'besser als Zufall': extra }; };
  console.log('Funding: Mittel je Tag %', (fund.mean * 2400).toFixed(4), 'echt ab', day(fund.first), 'Lücken', [...A.ganz.flat()].reduce((s, c) => s + c.holes, 0));
  const played = Object.fromEntries(Object.entries(rows).map(([k, keep]) => [k, A.ganz.flatMap((d) => pick(d, keep))]));
  console.log('\nTEST A'); console.table(Object.entries(played).flatMap(([k, t]) => halves(k, t)));
  const areas = Object.fromEntries(Object.entries(played).map(([k, t]) => [k, range(t, weeks, random(11))]));
  for (const [k, a] of Object.entries(areas)) console.log('97,5 %', k, a.map(f).join(' bis '));
  const pool = A.ganz.flat(), m = pool.filter(rows.beide).length, rnd = random(12), means = [], counts = [], ids = pool.map((_, i) => i), on = new Uint8Array(pool.length);
  let id = 0; const numbered = A.ganz.map((d) => d.map((c) => ({ ...c, id: id++ })));
  for (let k = 0; k < RUNS; k++) {
    on.fill(0);
    for (let i = 0; i < m; i++) { const j = i + Math.floor(rnd() * (ids.length - i)); [ids[i], ids[j]] = [ids[j], ids[i]]; on[ids[i]] = 1; }
    const s = sums(numbered.flatMap((d) => (d.length ? pick(d, (c) => on[c.id]) : [])));
    means.push(s.mean); counts.push(s.n);
  }
  const own = sums(played.beide).mean, share = means.filter((x) => x < own).length / RUNS, sorted = [...means].sort((a, b) => a - b);
  console.log(`Zufall: ${m} von ${pool.length} Signalen, im Mittel ${(counts.reduce((a, b) => a + b, 0) / RUNS).toFixed(1)} Trades, Schnitt ${f(means.reduce((a, b) => a + b, 0) / RUNS)}, Grenze 98,75 % ${f(sorted[Math.ceil(RUNS * (1 - TAIL)) - 1])}, "beide" ${f(own)} besser als ${(share * 100).toFixed(2)} %`);
  console.log(verdict(played.beide, areas.beide, share >= 1 - TAIL));
  // Test B
  const B = [];
  for (const w of weeks) {
    if (w < START || w + WEEK > END) continue;
    const before = barsOf(minutes, FIRST, w - WEEK, w, HOURS4), bars = barsOf(minutes, FIRST, w, w + WEEK, HOURS4), one = barsOf(minutes, FIRST, w, w + WEEK, 60);
    // playDay rechnet das Kerzenende mit 15 Minuten, deshalb die Grenze passend zur letzten Kerze
    const p = playDay(week.get(w), before, bars, { from: w, to: w + WEEK - HOURS4 + STEP });
    B.push(...pick(price(chances(p.signals, bars, HOURS4, one, 60, w + WEEK))).map((c) => ({ ...c, day: w, form: form.get(w) })));
  }
  const bWeeks = weeks.filter((w) => w >= START && w + WEEK <= END), area = range(B, bWeeks, random(13));
  console.log('\nTEST B', bWeeks.length, 'Wochen'); console.table(halves('B', B)); console.log('97,5 %', area.map(f).join(' bis '), 'Setups', JSON.stringify(Object.fromEntries([...'ABCDEF'].map((s) => [s, B.filter((t) => t.setup === s).length]))), 'Ausstieg', JSON.stringify(Object.fromEntries(['stop', 'target', 'time'].map((h) => [h, B.filter((t) => t.how === h).length]))));
  console.log(verdict(B, area));
  console.log('\nINFO Wochenformen (abgeschlossene Wochen)');
  const count = (list) => list.reduce((o, w) => ({ ...o, [form.get(w)]: (o[form.get(w)] ?? 0) + 1 }), {});
  console.log('für Test A', weeks.length, count(weeks), 'für Test B', count(bWeeks));
  console.table(['P', 'b', 'D', 'unklar'].flatMap((w) => ['long', 'short'].map((s) => row(`${w} ${s}`, played['ohne Filter'].filter((c) => c.form === w && c.side === s)))));
  console.log('INFO 17 bis 23 Uhr'); console.table(Object.entries(rows).map(([k, keep]) => row(k, A.abend.flatMap((d) => pick(d, keep)))));
  if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify({ ...played, B, abend: A.abend.flatMap((d) => pick(d, rows.beide)), forms: [...form] }));
}
