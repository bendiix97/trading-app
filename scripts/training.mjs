// Holt Krakens offizielles Futures-Archiv für das Training: 15-Minuten-Kerzen (BTC, ETH, SOL) und Tageskerzen vieler K-Perps.
// Einmalig von Hand: NODE_USE_ENV_PROXY=1 node scripts/training.mjs   Ergebnis: public/training/, liegt im Repo.
import { mkdir, rm, writeFile } from 'node:fs/promises';
const API = 'https://futures.kraken.com/', DAY = 86400, PF = 1648080000; // 24.03.2022: ab hier die heutigen Kontrakte
const NOW = Math.floor(Date.now() / 1000 / DAY) * DAY; // nur volle Tage
const dir = new URL('../public/training/', import.meta.url);
async function json(path) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(API + path, { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`${path}: Status ${r.status}`);
      return await r.json();
    } catch (e) { if (k > 5) throw e; await new Promise((ok) => setTimeout(ok, 1500 * (k + 1))); }
  }
}
/** Alle Kerzen als [Zeit, o, h, l, c], an Lücken getrennt. */
async function load(symbol, name, step, begin, stop) {
  const all = new Map();
  for (let from = begin; from < stop; from += 1900 * step) {
    const { candles } = await json(`api/charts/v1/trade/${symbol}/${name}?from=${from}&to=${Math.min(stop, from + 1900 * step) - 1}`);
    for (const c of candles) if (c.time / 1000 >= begin && c.time / 1000 < stop) all.set(c.time / 1000, [c.time / 1000, ...[c.open, c.high, c.low, c.close].map(Number)]);
  }
  const runs = [];
  for (const b of [...all.values()].sort((x, y) => x[0] - y[0])) {
    const [t, o, h, l, c] = b;
    if (!(l > 0 && l <= Math.min(o, c) && h >= Math.max(o, c))) throw new Error(`${symbol}: unmögliche Kerze ${t}`);
    if (runs.length && t - runs.at(-1).at(-1)[0] === step) runs.at(-1).push(b); else runs.push([b]);
  }
  return runs;
}
// So viele Nachkommastellen, dass der Kurs mindestens 5 Ziffern hat
const digitsOf = (bars) => Math.min(9, Math.max(0, 4 - Math.floor(Math.log10(Math.min(...bars.map((b) => b[3]))))));
/** Kompakt: Abstand zum vorigen Schluss, Körper, Docht oben, Docht unten (wie public/kerzen). */
function pack(bars, digits) {
  const k = (v) => Math.round(v * 10 ** digits);
  let before = k(bars[0][1]);
  const d = bars.flatMap(([, ...v]) => { const [o, h, l, c] = v.map(k), x = [o - before, c - o, h - Math.max(o, c), Math.min(o, c) - l]; before = c; return x; });
  return { t: bars[0][0], start: k(bars[0][1]), digits, d };
}
const save = (name, x) => writeFile(new URL(`${name}.json`, dir), JSON.stringify(x));
async function pool(list, work) { const todo = [...list]; await Promise.all(Array.from({ length: 6 }, async () => { while (todo.length) await work(todo.shift()); })); }

await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });
const { instruments } = await json('derivatives/api/v3/instruments');
const old = instruments.filter((x) => x.symbol.startsWith('PF_') && !x.tradfi && x.platformsPermitted?.includes('europa') && x.openingDate < '2022-10-01');
const index = { day: {}, trend: {} };
// Ein Stück: 2 Tage Vorlauf und 30 Tage zum Spielen
await pool([['btc', 'PF_XBTUSD', 0], ['eth', 'PF_ETHUSD', 1], ['sol', 'PF_SOLUSD', 2]], async ([coin, symbol, digits]) => {
  let n = 0;
  const runs = await load(symbol, '15m', 900, PF, NOW);
  for (const run of runs) for (let i = 0; i + 96 * 12 <= run.length; i += 96 * 30) await save(`day-${coin}-${n++}`, pack(run.slice(i, i + 96 * 32), digits));
  index.day[coin] = n;
  console.log(coin, runs.map((r) => r.length), n);
});
// Tageskerzen: jeder Coin eine Datei, dazu Bitcoin und Ethereum aus dem älteren Kontrakt ab 2020
const jobs = [...old.map((x) => [x.symbol.slice(3, -3).replace('XBT', 'BTC'), x.symbol, PF, NOW]), ['BTC', 'PI_XBTUSD', 1582502400, PF], ['ETH', 'PI_ETHUSD', 1582502400, PF]];
const btc = {};
await pool(jobs, async ([name, symbol, begin, stop]) => {
  const runs = (await load(symbol, '1d', DAY, begin, stop));
  if (name === 'BTC') for (const b of runs.flat()) btc[b[0]] = b[4];
  for (const [i, run] of runs.filter((r) => r.length >= 300).entries()) {
    const key = `${name.toLowerCase()}${symbol.startsWith('PI') ? '-alt' : ''}${i ? `-${i}` : ''}`;
    await save(`trend-${key}`, pack(run, digitsOf(run)));
    index.trend[key] = name;
  }
  if (runs.length > 1) console.log(symbol, 'Lücken', runs.map((r) => r.length).join());
});
const days = Object.keys(btc).map(Number).sort((a, b) => a - b);
if (days.some((t, i) => i && t - days[i - 1] !== DAY)) throw new Error('Bitcoin hat Lücken');
await save('ampel', { t: days[0], c: days.map((t) => btc[t]) });
index.trend = Object.fromEntries(Object.entries(index.trend).sort());
await save('index', index);
console.log(Object.keys(index.trend).length, 'Reihen im Tageschart');
