// Holt die 1-Minuten-Kerzen von Kraken Futures (PF_XBTUSD) für den Test der höheren Linien. Zu groß für das Repo.
// NODE_USE_ENV_PROXY=1 node scripts/pbd-minuten.mjs <Zieldatei>   Float64 je Minute: Eröffnung, Hoch, Tief, Schluss, Volumen. Fehlende Minuten sind NaN.
import { writeFile } from 'node:fs/promises';
import { FIRST } from './pbd-hoeher.mjs';
const PER = 2000, last = Math.floor(Date.now() / 86_400_000) * 86400, n = (last - FIRST) / 60, out = new Float64Array(n * 5).fill(NaN);
async function load(from, to) {
  for (let k = 0; ; k++) try {
    const r = await fetch(`https://futures.kraken.com/api/charts/v1/trade/PF_XBTUSD/1m?from=${from}&to=${to - 1}`, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`Status ${r.status}`);
    const j = await r.json();
    if (j.more_candles) throw new Error('Antwort unvollständig');
    return j.candles;
  } catch (e) { if (k > 6) throw e; await new Promise((ok) => setTimeout(ok, 1000 * (k + 1))); }
}
const todo = Array.from({ length: Math.ceil(n / PER) }, (_, i) => FIRST + i * PER * 60);
await Promise.all(Array.from({ length: 6 }, async () => {
  while (todo.length) {
    const from = todo.shift();
    for (const c of await load(from, Math.min(from + PER * 60, last))) {
      const t = c.time / 1000, i = (t - FIRST) / 60, b = [c.open, c.high, c.low, c.close, c.volume].map(Number);
      if (!Number.isInteger(i) || i < 0 || i >= n) continue;
      if (!(b[2] > 0 && b[2] <= Math.min(b[0], b[3]) && b[1] >= Math.max(b[0], b[3]) && b[4] >= 0)) throw new Error(`Unmögliche Kerze ${t}`);
      out.set(b, i * 5);
    }
  }
}));
await writeFile(process.argv[2], out);
let missing = 0;
for (let i = 0; i < n; i++) if (Number.isNaN(out[i * 5])) missing++;
console.log(n, 'Minuten, fehlend', missing);
