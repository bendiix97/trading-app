// Holt Krakens offizielles Futures-Archiv (1-Stunden-Kerzen; Bitcoin und Ethereum seit 2020, Solana seit 2022) für die Chart-Schule.
// Einmalig von Hand: NODE_USE_ENV_PROXY=1 node scripts/kerzen.mjs   Ergebnis: public/kerzen/, liegt im Repo.
import { mkdir, rm, writeFile } from 'node:fs/promises';
const HOUR = 3600, SIZE = 2400, STEP = 1800; // Stücke überlappen, weil jedes Stück 600 Stunden Vorlauf braucht
const PF = 1648036800; // 23.03.2022, 12 Uhr UTC: ab hier der heutige Kontrakt, davor der ältere
const COINS = { btc: [['PI_XBTUSD', 1, 1582502400, PF], ['PF_XBTUSD', 0, PF]], eth: [['PI_ETHUSD', 1, 1582502400, PF], ['PF_ETHUSD', 1, PF]], sol: [['PF_SOLUSD', 2, PF]] };
const dir = new URL('../public/kerzen/', import.meta.url), index = {};
await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });
await Promise.all(Object.entries(COINS).map(async ([coin, contracts]) => {
 let n = 0;
 for (const [symbol, digits, begin, stop = Math.floor(Date.now() / 1000)] of contracts) {
  const all = new Map();
  for (let from = begin; from < stop;) {
    const r = await fetch(`https://futures.kraken.com/api/charts/v1/trade/${symbol}/1h?from=${from}`);
    if (!r.ok) throw new Error(`${symbol}: Status ${r.status}`);
    const { candles, more_candles: more } = await r.json();
    if (!candles.length) break;
    for (const c of candles) if (c.time / 1000 < stop) all.set(c.time / 1000, [c.open, c.high, c.low, c.close].map((v) => Math.round(Number(v) * 10 ** digits)));
    from = candles.at(-1).time / 1000 + HOUR;
    if (!more) break;
    await new Promise((ok) => setTimeout(ok, 300));
  }
  const times = [...all.keys()].sort((a, b) => a - b).slice(0, -1); // die letzte läuft noch
  const bad = times.filter((t) => { const [o, h, l, c] = all.get(t); return !(l > 0 && l <= Math.min(o, c) && h >= Math.max(o, c)); });
  if (bad.length) throw new Error(`${symbol}: ${bad.length} unmögliche Kerzen`);
  // An Lücken trennen, dann in Stücke teilen
  const runs = [];
  times.forEach((t, i) => { if (i && t - times[i - 1] === HOUR) runs.at(-1).push(t); else runs.push([t]); });
  for (const run of runs) for (let i = 0; i + SIZE / 2 <= run.length; i += STEP) {
    let before = all.get(run[i])[0];
    // Kompakt: Abstand zum vorigen Schluss, Körper, Docht oben, Docht unten
    const d = run.slice(i, i + SIZE).flatMap((t) => { const [o, h, l, c] = all.get(t), x = [o - before, c - o, h - Math.max(o, c), Math.min(o, c) - l]; before = c; return x; });
    await writeFile(new URL(`${coin}-${n++}.json`, dir), JSON.stringify({ t: run[i], start: all.get(run[i])[0], digits, d }));
  }
  console.log(symbol, times.length, 'Kerzen,', runs.length - 1, 'Lücken,', n, 'Stücke, bis', new Date(times.at(-1) * 1000).toISOString());
 }
 index[coin] = n;
}));
await writeFile(new URL('index.json', dir), JSON.stringify(index));
