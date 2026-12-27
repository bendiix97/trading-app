// Test: Drehen POC, VAH und VAL den Kurs öfter als Zufallspreise? Tag, Woche, Monat, Quartal und Zonen aus zwei Zeiträumen. Nicht Teil der App.
// node scripts/pbd-hoeher.mjs [Datei für alle Fälle]   Gegenprobe mit künstlichen Kursen: node scripts/pbd-hoeher.mjs gegenprobe [Läufe]
// Regeln und Ergebnis in SPEC.md. Nicht ändern und nicht optimieren.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { FIRST, readMinutes } from './pbd-minuten.mjs';
import { linesOf, SHARE, valueArea } from '../src/pbd.ts';

export const START = Date.UTC(2023, 0, 1) / 1000; // Vorlauf ab 1.10.2022, gemessen wird ab 2023
const DAY = 86400, WAY = 0.01, NEAR = 0.003, AWAY = 0.0025, DRAWS = 500, ENOUGH = 0.1; // ENOUGH: Passen weniger Zufallspreise neben die Linien, fehlt der Vergleich
export const KINDS = ['Tag', 'Woche', 'Monat', 'Quartal'];
/** Beginn des Zeitraums, in dem t liegt, und des nächsten. Sekunden, UTC. Die Woche beginnt am Montag. */
export function period(kind, t) {
  const d = new Date(t * 1000), day = Math.floor(t / DAY) * DAY, y = d.getUTCFullYear(), m = d.getUTCMonth(), at = (k) => Date.UTC(y, k, 1) / 1000;
  if (kind === 'Tag') return [day, day + DAY];
  if (kind === 'Woche') { const a = day - ((d.getUTCDay() + 6) % 7) * DAY; return [a, a + 7 * DAY]; }
  return kind === 'Monat' ? [at(m), at(m + 1)] : [at(m - (m % 3)), at(m - (m % 3) + 3)];
}
/** Volumenprofil wie profile() in src/pbd.ts, aber für lange Zeiträume ohne Zwischenlisten. null: Eine Minute fehlt. */
export function lines(data, from, to, levels) {
  let high = -Infinity, low = Infinity;
  if (from < 0 || to * 5 > data.length) return null;
  for (let i = from * 5; i < to * 5; i += 5) { if (Number.isNaN(data[i])) return null; high = Math.max(high, data[i + 1]); low = Math.min(low, data[i + 2]); }
  const size = (high - low) / levels, out = Array(levels).fill(0), at = (p) => Math.max(0, Math.min(levels - 1, Math.floor((high - p) / size)));
  if (!(size > 0)) return null;
  for (let i = from * 5; i < to * 5; i += 5) {
    const h = data[i + 1], l = data[i + 2], v = data[i + 4], a = at(h), b = at(l);
    if (a === b) { out[a] += v; continue; }
    for (let k = a; k <= b; k++) out[k] += v * Math.max(0, Math.min(h, high - k * size) - Math.max(l, high - (k + 1) * size)) / (h - l);
  }
  return linesOf(data[from * 5], high, low, valueArea(out), levels);
}

const BLOCK = 60;
/** Misst eine erste Berührung. Rückgabe: 'gedreht', 'durch', 'unklar' (beides in derselben Minute), 'offen' (Datenende) oder null (nicht berührt). */
export function meter(data) {
  const n = data.length / 5, hi = [], lo = [];
  for (let b = 0; b * BLOCK < n; b++) {
    let h = -Infinity, l = Infinity;
    for (let i = b * BLOCK; i < Math.min(n, (b + 1) * BLOCK); i++) { const x = data[i * 5 + 1], y = data[i * 5 + 2]; if (x > h) h = x; if (y < l) l = y; }
    hi.push(h); lo.push(l);
  }
  /** Erste Minute in [from, to), deren Hoch up erreicht oder deren Tief down erreicht. */
  const find = (from, to, up, down) => {
    for (let i = from; i < to;) {
      if (i % BLOCK === 0 && i + BLOCK <= to && hi[i / BLOCK] < up && lo[i / BLOCK] > down) { i += BLOCK; continue; }
      if (data[i * 5 + 1] >= up || data[i * 5 + 2] <= down) return i;
      i++;
    }
    return -1;
  };
  return (from, to, price) => {
    const above = data[from * 5] > price, touch = above ? find(from, to, Infinity, price) : find(from, to, price, -Infinity); // Kurs kommt von oben oder von unten
    if (touch < 0) return null;
    const up = price * (1 + WAY), down = price * (1 - WAY);
    // In der Minute der Berührung zählt nur das Durchlaufen: Der Weg zurück könnte davor liegen.
    if (above ? data[touch * 5 + 2] <= down : data[touch * 5 + 1] >= up) return 'durch';
    const i = find(touch + 1, n, up, down);
    if (i < 0) return 'offen';
    const u = data[i * 5 + 1] >= up, d = data[i * 5 + 2] <= down;
    return u && d ? 'unklar' : u === above ? 'gedreht' : 'durch';
  };
}

/** Fester Zufall, damit jeder Lauf dasselbe ergibt. */
export function random(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Alle Fälle: eine Linie oder Zone samt Quote der Zufallspreise dazu. */
export function cases(data, rnd = random(1), draws = DRAWS) {
  const n = data.length / 5, idx = (t) => (t - FIRST) / 60, measure = meter(data), out = [], made = new Map(), skipped = {};
  const of = (kind, a, b) => { const k = `${kind}${a}`; if (!made.has(k)) made.set(k, lines(data, idx(a), idx(b), kind === 'Tag' ? 50 : 100)); return made.get(k); };
  for (const [k, kind] of KINDS.entries()) {
    for (let [a, b] = period(kind, START); idx(a) < n; [a, b] = period(kind, b)) {
      if (a < START) continue; // erster ganzer Folgezeitraum ab 2023
      const from = idx(a), to = Math.min(n, idx(b)), open = data[from * 5], whole = idx(b) <= n;
      if (Number.isNaN(open)) continue;
      const now = KINDS.map((x) => { const [s] = period(x, a), [p] = period(x, s - 1); return of(x, p, s); }); // letzter abgeschlossener Zeitraum jeder Größe
      if (!now[k]) { skipped[kind] = (skipped[kind] ?? 0) + 1; continue; }
      const real = now.flatMap((l) => (l ? [l.poc, l.vah, l.val] : [])), own = ['poc', 'vah', 'val'].map((name) => ({ group: kind, name: name.toUpperCase(), price: now[k][name] }));
      const zones = own.flatMap(({ price }) => KINDS.slice(k + 1).flatMap((other, j) => {
        const l = now[k + 1 + j], near = l && [l.poc, l.vah, l.val].sort((x, y) => Math.abs(x - price) - Math.abs(y - price))[0];
        return near && Math.abs(near - price) / ((near + price) / 2) <= NEAR ? [{ group: `${kind} + ${other}`, name: 'Zone', price: (near + price) / 2 }] : [];
      }));
      for (const x of [...own, ...zones]) {
        const result = measure(from, to, x.price), gap = x.price / open - 1, tally = [[0, 0, 0], [0, 0, 0]]; // [gedreht, entschieden, gemessen]: beide Seiten, nur gleiche Seite
        for (const [mode, t] of tally.entries()) for (let i = 0; i < draws; i++) {
          const side = mode ? Math.sign(gap) : rnd() < 0.5 ? -1 : 1, p = open * (1 + side * Math.abs(gap) * (0.5 + rnd()));
          if (real.some((r) => Math.abs(p / r - 1) < AWAY)) continue;
          const r = measure(from, to, p);
          t[2]++;
          if (r === 'gedreht') t[0]++;
          if (r === 'gedreht' || r === 'durch') t[1]++;
        }
        out.push({ ...x, at: a, whole, gap, result, random: tally.map(([y, z, all]) => (all >= draws * ENOUGH ? [y / all, z / all] : null)) });
      }
    }
  }
  return { cases: out, skipped };
}

/**
 * Quote, Zufallsquote und Unterschied mit 95 %-Bereich. Gezogen werden ganze Zeiträume (beim Tag und seinen Zonen ganze Wochen).
 * Die Zufallspreise zählen unabhängig davon, ob die echte Linie berührt wurde. Sonst wählt der Vergleich Tage aus, an denen der Kurs gedreht hat.
 */
export function summary(list, mode = 0, rnd = random(2), rounds = 4000) {
  const decided = (c) => c.result === 'gedreht' || c.result === 'durch', count = (r) => list.filter((c) => c.result === r).length;
  const good = list.filter((c) => c.random[mode] && c.result !== 'offen' && c.result !== 'unklar'), done = good.filter(decided), base = { lines: list.length, open: count('offen'), unclear: count('unklar'), n: done.length, alone: list.filter(decided).length - done.length };
  if (!done.length) return { ...base, periods: 0, few: true };
  const groups = new Map();
  for (const c of good) {
    const key = c.group.startsWith('Tag') ? period('Woche', c.at)[0] : c.at, g = groups.get(key) ?? groups.set(key, [0, 0, 0, 0]).get(key);
    if (c.result === 'gedreht') g[0]++;
    if (decided(c)) g[1]++;
    g[2] += c.random[mode][0]; g[3] += c.random[mode][1];
  }
  const g = [...groups.values()], rates = [], diffs = [], of = (pick) => { const t = [0, 0, 0, 0]; for (let i = 0; i < g.length; i++) { const x = g[pick(i)]; for (let k = 0; k < 4; k++) t[k] += x[k]; } return [t[0] / t[1], t[2] / t[3]]; };
  for (let r = 0; r < rounds; r++) { const [x, y] = of(() => Math.floor(rnd() * g.length)); if (Number.isFinite(x - y)) { rates.push(x); diffs.push(x - y); } }
  const range = (x) => { x.sort((a, b) => a - b); return [x[Math.floor(x.length * 0.025)], x[Math.ceil(x.length * 0.975) - 1]]; }, [rate, chance] = of((i) => i), periods = new Set(done.map((c) => c.at)).size;
  return { ...base, periods, rate, rateRange: range(rates), chance, diff: rate - chance, diffRange: range(diffs), few: done.length < 30 || periods < 30 };
}

/** Künstliche Kurse: jede Minute zufällig gespiegelt. Schwankung und Volumen bleiben, Linien können hier nichts bedeuten. */
export function mirrored(d, rnd) {
  const x = new Float64Array(d.length);
  let p = Math.log(d[0]);
  for (let i = 0; i < d.length; i += 5) {
    const o = Math.log(d[i]), s = rnd() < 0.5 ? 1 : -1, [a, b, c] = [1, 2, 3].map((k) => (Math.log(d[i + k]) - o) * s);
    x.set([Math.exp(p), Math.exp(p + Math.max(a, b)), Math.exp(p + Math.min(a, b)), Math.exp(p + c), d[i + 4]], i);
    p += c;
  }
  return x;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await readMinutes();
  if (process.argv[2] === 'gegenprobe') {
    const runs = Array.from({ length: Number(process.argv[3] ?? 12) }, (_, i) => cases(mirrored(data, random((i + 1) * 7919)), random(i + 1), 200).cases);
    for (const kind of [...KINDS, 'Zone']) {
      const d = runs.map((all) => summary(all.filter((c) => (kind === 'Zone' ? c.name === 'Zone' : c.group === kind)), 0, random(2), 200).diff * 100), m = d.reduce((s, v) => s + v, 0) / d.length;
      console.log(kind.padEnd(8), 'Unterschied im Mittel', m.toFixed(1), '±', (2 * Math.sqrt(d.reduce((s, v) => s + (v - m) ** 2, 0) / d.length / (d.length - 1))).toFixed(1), 'Punkte. Muss bei null liegen.');
    }
    process.exit();
  }
  const { cases: all, skipped } = cases(data);
  if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(all));
  const p = (x) => (x * 100).toFixed(1).padStart(5), show = (name, list, mode) => {
    const s = summary(list, mode);
    console.log(name.padEnd(26), `Linien ${String(s.lines).padStart(4)}  entschieden ${String(s.n).padStart(4)}  Zeiträume ${String(s.periods).padStart(4)}`, s.rate === undefined ? '' : ` Quote ${p(s.rate)} [${s.rateRange.map(p)}]  Zufall ${p(s.chance)}  Unterschied ${p(s.diff)} [${s.diffRange.map(p)}]`, `offen ${s.open} unklar ${s.unclear} ohne Vergleich ${s.alone}${s.few ? '  ZU WENIG' : ''}`);
  };
  console.log('Minuten', data.length / 5, 'Value Area', SHARE, 'Zeiträume ohne Linien', JSON.stringify(skipped));
  for (const [mode, title] of ['Zufallspreise auf beiden Seiten (Hauptvergleich)', 'Zufallspreise nur auf derselben Seite (Kontrolle)'].entries()) {
    console.log(`\n${title}`);
    for (const kind of KINDS) { const mine = all.filter((c) => c.group === kind); show(`${kind} alle`, mine, mode); for (const x of ['POC', 'VAH', 'VAL']) show(`  ${kind} ${x}`, mine.filter((c) => c.name === x), mode); }
    const zones = all.filter((c) => c.name === 'Zone');
    for (const g of new Set(zones.map((c) => c.group))) show(`Zone ${g}`, zones.filter((c) => c.group === g), mode);
  }
  const cut = Date.UTC(2025, 0, 1) / 1000;
  console.log('\nHauptvergleich nach Jahren');
  for (const kind of KINDS) for (const [name, ok] of [['2023-24', (c) => c.at < cut], ['2025-26', (c) => c.at >= cut]]) show(`${kind} ${name}`, all.filter((c) => c.group === kind && ok(c)), 0);
}
