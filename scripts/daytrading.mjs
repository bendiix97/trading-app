// Suche nach einer Daytrading-Strategie: fünf Ideen, BTC, ETH, SOL. Nicht Teil der App. Regeln am Ende von SPEC.md, nicht ändern und nicht optimieren.
// node scripts/daytrading.mjs 1 [Datei für alle Trades]   Phase 1 (2023 und 2024). Öffnet keine Kerzen ab 2025.
// NODE_USE_ENV_PROXY=1 node scripts/daytrading.mjs 2 [Datei]   Phase 2, nur für Ideen, die Phase 1 bestehen, und nur einmal. Braucht vorher die Kerzen ab 2025 (scripts/pbd-minuten.mjs).
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { berlinHours, DAY } from '../src/pbd.ts';
import { ema } from '../src/signals.ts';
import { random } from './pbd-hoeher.mjs';
import { COINS, FIRST, readMinutes } from './pbd-minuten.mjs';

const M15 = 900, H4 = 4 * 3600, WEEK = 7 * DAY, FEE = 0.0005, SLIP = 0.0002, FIXED = 0.0003, MIN_STOP = 0.01, LOCK = new URL('../daten/daytrading-phase2.json', import.meta.url);
const PHASES = { 1: [Date.UTC(2023, 0, 1) / 1000, Date.UTC(2025, 0, 1) / 1000], 2: [Date.UTC(2025, 0, 1) / 1000, Date.UTC(2026, 11, 27) / 1000] };
export const IDEAS = { 1: 'Tagesbewegung', 2: 'US-Eröffnung', 3: 'Tagesrichtung', 4: 'Übertreibung', 5: 'Trend 4 Std.' };

/** ATR nach Wilder, ein Wert je Kerze, vorher NaN. Gleich wie atrLine in src/trend.ts (die Datei lässt sich ohne Vite nicht laden). */
function atrLine(bars, n = 20) {
  let a = 0;
  return bars.map((b, i) => {
    if (!i) return NaN;
    const p = bars[i - 1].c, tr = Math.max(b.h, p) - Math.min(b.l, p);
    a = i <= n ? a + tr / n : a + (tr - a) / n;
    return i < n ? NaN : a;
  });
}
/** Kerzen aus Minuten (Float64 je Minute: Eröffnung, Hoch, Tief, Schluss, Volumen). first: 0 Uhr UTC */
export function frames(d, first) {
  const bars = (step) => Array.from({ length: Math.floor(d.length / 5 / (step / 60)) }, (_, k) => {
    const a = k * (step / 60) * 5, b = a + (step / 60) * 5, x = { t: first + k * step, o: d[a], h: -Infinity, l: Infinity, c: d[b - 2], v: 0 };
    for (let i = a; i < b; i += 5) { if (!(d[i + 2] > 0)) throw new Error('Minute fehlt'); x.h = Math.max(x.h, d[i + 1]); x.l = Math.min(x.l, d[i + 2]); x.v += d[i + 4]; }
    return x;
  });
  const m15 = bars(M15), h4 = bars(H4), d1 = bars(DAY);
  return { d, first, m15, h4, d1, atrD: atrLine(d1), atr4: atrLine(h4), ema4: ema(h4.map((b) => b.c), 200) };
}
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23' });
/** 9:30 Uhr New York am UTC-Tag, in Sekunden */
export const nyRange = (day) => day + (9.5 + 12 - Number(clock.format((day + DAY / 2) * 1000))) * 3600;

/** Verfolgt eine Position Minute für Minute bis end. */
function exit(f, t, end) {
  const { d, first } = f, long = t.side === 'long';
  for (let s = t.at; s < end; s += 60) {
    const i = ((s - first) / 60) * 5, until = s + 60;
    if (long ? d[i + 2] <= t.stop : d[i + 1] >= t.stop) return { ...t, until, how: 'stop', price: long ? Math.min(t.stop, d[i]) : Math.max(t.stop, d[i]) };
    if (t.target !== undefined && (long ? d[i + 1] >= t.target : d[i + 2] <= t.target)) return { ...t, until, how: 'target', price: t.target };
  }
  return { ...t, until: end, how: 'time', price: d[((end - 60 - first) / 60) * 5 + 3] };
}
const wide = (t) => (t.side === 'long' ? t.entry - t.stop : t.stop - t.entry) / t.entry >= MIN_STOP;
const openAt = (f, t) => f.d[((t - f.first) / 60) * 5];

/** Mehr als way über (1) oder unter (-1) dem Bezugskurs? Genau an der Grenze: 0, auch wenn der Rechner in der 12. Stelle rundet. */
export const beyond = (price, base, way) => (price - base > way + 1e-9 ? 1 : base - price > way + 1e-9 ? -1 : 0);
const sideOf = (x) => (x > 0 ? 'long' : x < 0 ? 'short' : null);
/** Bedingung nach dem Schluss der 15-Minuten-Kerze k: 'long', 'short' oder null */
function state(idea, f, day, k) {
  const c = f.m15[k].c, j = (day - f.first) / DAY, a = f.atrD[j - 1], open = f.d1[j].o;
  if (idea === 4) return sideOf(-beyond(c, f.m15[k - 16].c, a));
  if (idea === 2) {
    const from = nyRange(day), week = new Date(day * 1000).getUTCDay(), q = (from - f.first) / M15;
    if (week === 0 || week === 6 || k < q + 4) return null;
    const hour = f.m15.slice(q, q + 4);
    return c > Math.max(...hour.map((b) => b.h)) ? 'long' : c < Math.min(...hour.map((b) => b.l)) ? 'short' : null;
  }
  return sideOf(beyond(c, open, idea === 1 ? 0.5 * (f.d1[j - 1].h - f.d1[j - 1].l) : 0.5 * a));
}
function oneDay(idea, f, day) {
  const { from, to } = berlinHours(day), last = idea === 3 ? from : to - 2 * 3600; // Schluss der Signalkerzen: 17 bis 21 Uhr
  for (let at = from; at <= last; at += M15) {
    const k = (at - f.first) / M15 - 1, side = state(idea, f, day, k);
    if (!side || (idea !== 3 && state(idea, f, day, k - 1) === side)) continue;
    const entry = openAt(f, at), sign = side === 'long' ? 1 : -1, t = { side, at, entry, stop: entry - sign * 0.5 * f.atrD[(day - f.first) / DAY - 1] };
    if (idea === 2) { const q = (nyRange(day) - f.first) / M15, hour = f.m15.slice(q, q + 4); t.stop = side === 'long' ? Math.min(...hour.map((b) => b.l)) : Math.max(...hour.map((b) => b.h)); }
    if (idea === 4) t.target = (f.m15[k].c + f.m15[k - 16].c) / 2;
    return wide(t) && (t.target === undefined || (t.target - entry) * sign > 0) ? [exit(f, t, to)] : [];
  }
  return [];
}
function trend(f, from, to) {
  const out = [];
  let pos = null;
  for (let at = from; at < to; at += H4) { // at: Schluss der Kerze k
    const k = (at - f.first) / H4 - 1;
    if (k < 200) continue;
    const b = f.h4[k], past = (n) => f.h4.slice(k - n, k), hi = (n) => Math.max(...past(n).map((x) => x.h)), lo = (n) => Math.min(...past(n).map((x) => x.l));
    if (pos && (pos.side === 'long' ? b.c < lo(10) : b.c > hi(10))) { out.push({ ...pos, until: at, how: 'trail', price: openAt(f, at) }); pos = null; }
    if (!pos) {
      const side = b.c > hi(20) && b.c > f.ema4[k] ? 'long' : b.c < lo(20) && b.c < f.ema4[k] ? 'short' : null, entry = openAt(f, at);
      if (side) { const t = { side, at, entry, stop: entry - (side === 'long' ? 2 : -2) * f.atr4[k] }; if (wide(t)) pos = t; }
    }
    if (pos) { const x = exit(f, { ...pos, at }, at + H4); if (x.how === 'stop') { out.push({ ...x, at: pos.at }); pos = null; } }
  }
  if (pos) out.push({ ...pos, until: to, how: 'time', price: f.d[((to - 60 - f.first) / 60) * 5 + 3] });
  return out;
}
/** Alle Trades einer Idee mit Einstieg von from bis vor to (0 Uhr UTC) */
export function run(idea, f, from, to) {
  if (idea === 5) return trend(f, from, to);
  const out = [];
  for (let day = from; day < to; day += DAY) if (f.atrD[(day - f.first) / DAY - 1] > 0) out.push(...oneDay(idea, f, day));
  return out;
}

/** rates: Stunde → Dollar je Coin, positiv: Long zahlt. Vor dem ersten Wert und in Lücken der feste Satz zulasten beider Richtungen. */
export function costOf(t, rates) {
  const sign = t.side === 'long' ? 1 : -1, risk = Math.abs(t.entry - t.stop), begin = rates.size ? Math.min(...rates.keys()) : Infinity;
  let funding = 0, real = 0, holes = 0;
  if (t.until <= begin) funding = ((t.until - t.at) / DAY) * FIXED * t.entry;
  else for (let h = Math.floor(t.at / 3600) * 3600; h < t.until; h += 3600) {
    const part = (Math.min(t.until, h + 3600) - Math.max(t.at, h)) / 3600, r = rates.get(h);
    if (r === undefined) { funding += (part / 24) * FIXED * t.entry; if (h >= begin) holes++; } else { funding += sign * r * part; real++; }
  }
  const move = (t.price - t.entry) * sign;
  return { gross: move / risk, net: (move - (t.entry + t.price) * (FEE + SLIP) - funding) / risk, funding, real, holes };
}
const sum = (list, key = 'net') => list.reduce((s, t) => s + t[key], 0), yearOf = (t) => new Date(t.at * 1000).getUTCFullYear();
export function down(list, key = 'net') {
  let at = 0, top = 0, most = 0;
  for (const t of [...list].sort((a, b) => a.until - b.until)) { at += t[key]; top = Math.max(top, at); most = Math.max(most, top - at); }
  return most;
}
const without3 = (list) => sum([...list].sort((a, b) => b.net - a.net).slice(3));
export function passed(list) {
  const r = { count: list.length >= 100, years: [2023, 2024].every((y) => sum(list.filter((t) => yearOf(t) === y)) > 0), coins: Object.keys(COINS).filter((c) => sum(list.filter((t) => t.coin === c)) > 0).length >= 2, best: without3(list) > 0 };
  return { ok: Object.values(r).every(Boolean), ...r };
}
const weekOf = (t) => Math.floor((t - 4 * DAY) / WEEK) * WEEK + 4 * DAY; // Montag 0 Uhr UTC
export function weeksOf(from, to) { const out = []; for (let w = weekOf(from); w < to; w += WEEK) out.push(w); return out; }
export function range99(list, weeks, rnd = random(5), runs = 10_000) {
  const by = new Map(weeks.map((w) => [w, [0, 0]])), means = [];
  for (const t of list) { const x = by.get(weekOf(t.at)); x[0] += t.net; x[1]++; }
  const all = [...by.values()];
  for (let r = 0; r < runs; r++) { let s = 0, n = 0; for (let i = 0; i < all.length; i++) { const x = all[Math.floor(rnd() * all.length)]; s += x[0]; n += x[1]; } if (n) means.push(s / n); }
  means.sort((a, b) => a - b);
  return [means[Math.floor(means.length * 0.005)], means[Math.ceil(means.length * 0.995) - 1]];
}
export const verdict2 = (total, [low]) => (total > 0 ? (low > 0 ? 'Bestanden' : 'Kandidat') : 'durchgefallen');

const f2 = (x) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(2);
function row(name, t) {
  const n = t.length, wins = (k) => ((t.filter((x) => x[k] > 0).length / n) * 100).toFixed(1);
  if (!n) return { Teil: name, n };
  return { Teil: name, n, 'Treffer % vor/nach': `${wins('gross')}/${wins('net')}`, 'Schnitt vor': f2(sum(t, 'gross') / n), 'Summe vor': f2(sum(t, 'gross')), 'Schnitt nach': f2(sum(t) / n), 'Summe nach': f2(sum(t)), 'Rückgang vor/nach': `${down(t, 'gross').toFixed(1)}/${down(t).toFixed(1)}`, 'Stop %': ((t.reduce((s, x) => s + Math.abs(x.stop / x.entry - 1), 0) / n) * 100).toFixed(2), 'ohne 3 beste': f2(without3(t)), Ausstieg: ['stop', 'target', 'trail', 'time'].map((h) => t.filter((x) => x.how === h).length).join('/') };
}
async function phase(nr, ideas) {
  const [from, to] = PHASES[nr], out = Object.fromEntries(ideas.map((i) => [i, []]));
  for (const coin of Object.keys(COINS)) {
    const f = frames(await readMinutes(coin, nr === 1 ? 2024 : Infinity), FIRST), rates = new Map();
    if (FIRST + f.d1.length * DAY < to) throw new Error(`${coin}: Kerzen fehlen`);
    if (nr === 2) {
      const r = await fetch(`https://futures.kraken.com/derivatives/api/v3/historical-funding-rates?symbol=${COINS[coin][0]}`);
      if (!r.ok) throw new Error(`Funding: Status ${r.status}`);
      for (const x of (await r.json()).rates) rates.set(Date.parse(x.timestamp) / 1000, x.fundingRate);
    }
    for (const i of ideas) out[i].push(...run(i, f, from, to).map((t) => ({ coin, ...t, ...costOf(t, rates) })));
  }
  return out;
}
function show(i, list, years) {
  console.log(`\nIDEE ${i}: ${IDEAS[i]}   (Ausstieg: Stop/Ziel/10-Kerzen-Marke/Zeit)`);
  console.table([row('alle', list), ...years.map((y) => row(String(y), list.filter((t) => yearOf(t) === y))), ...Object.keys(COINS).map((c) => row(c, list.filter((t) => t.coin === c))), ...['long', 'short'].map((s) => row(s, list.filter((t) => t.side === s)))]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = [1, 2, 3, 4, 5], one = await phase(1, all), good = all.filter((i) => passed(one[i]).ok);
  if (process.argv[2] === '2') {
    if (!good.length) throw new Error('Keine Idee hat Phase 1 bestanden. Phase 2 bleibt zu.');
    if (existsSync(LOCK)) throw new Error('Phase 2 wurde schon geöffnet.');
    const two = await phase(2, good), weeks = weeksOf(...PHASES[2]);
    await writeFile(LOCK, JSON.stringify(two));
    for (const i of good) { show(i, two[i], [2025, 2026]); const r = range99(two[i], weeks); console.log('99 %', r.map(f2).join(' bis '), verdict2(sum(two[i]), r), 'Funding-Lücken', two[i].reduce((s, t) => s + t.holes, 0)); }
  } else if (process.argv[2] === '1') {
    for (const i of all) { show(i, one[i], [2023, 2024]); console.log(passed(one[i])); }
    console.log('\nPhase 1 bestanden:', good.length ? good.join(', ') : 'keine');
    if (process.argv[3]) await writeFile(process.argv[3], JSON.stringify(one));
  } else throw new Error('Phase 1 oder 2 angeben');
}
