// Minutenkerzen von Kraken Futures ab 1.10.2022 für Tests, je Jahr eine gepackte Datei: Bitcoin in daten/minuten, eth und sol in Unterordnern (nicht Teil der App).
// Neu holen: NODE_USE_ENV_PROXY=1 node scripts/pbd-minuten.mjs [btc|eth|sol] [Ende, z. B. 2025-01-01, zählt nicht mit]   Lesen: readMinutes(Coin, letztes Jahr), Float64 je Minute: Eröffnung, Hoch, Tief, Schluss, Volumen.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';
export const FIRST = Date.UTC(2022, 9, 1) / 1000; // Beginn der Daten
const PRICE = 10, VOLUME = 1e4;
export const COINS = { btc: ['PF_XBTUSD', '', PRICE, VOLUME], eth: ['PF_ETHUSD', 'eth/', 10, 1e3], sol: ['PF_SOLUSD', 'sol/', 100, 100] }; // Kraken-Name, Ordner, Stellen von Kurs und Volumen
const dirOf = (coin) => new URL(`../daten/minuten/${COINS[coin][1]}`, import.meta.url);

/** Ganze Zahlen (Preise auf 0,1, Volumen auf 0,0001) als Abstände, Spalte für Spalte, Byte für Byte, dann Brotli. Die wenigen Minuten mit krummen Werten stehen genau am Ende. */
export function pack(data, price = PRICE, volume = VOLUME) {
  const n = data.length / 5, cols = Array.from({ length: 5 }, () => new Int32Array(n)), exact = [];
  const whole = (v, k) => { const w = Math.round(v * k); if (!Number.isFinite(w) || Math.abs(w) > 1e9) throw new Error(`Wert passt nicht: ${v}`); return w; };
  let before = 0;
  for (let i = 0; i < n; i++) {
    const [o, h, l, c] = data.subarray(i * 5, i * 5 + 4).map((v) => whole(v, price));
    [o - before, h - Math.max(o, c), Math.min(o, c) - l, c - o, whole(data[i * 5 + 4], volume)].forEach((v, k) => { cols[k][i] = v; });
    before = c;
    const row = [...data.subarray(i * 5, i * 5 + 5)];
    if (row.some((v, k) => { const w = v * (k < 4 ? price : volume); return Math.abs(w - Math.round(w)) > 1e-3; })) exact.push([i, ...row]);
  }
  const tail = Buffer.from(JSON.stringify(exact)), out = Buffer.alloc(n * 20 + tail.length + 4);
  tail.copy(out, n * 20);
  out.writeUInt32LE(tail.length, out.length - 4);
  cols.forEach((col, k) => col.forEach((v, i) => { const z = ((v << 1) ^ (v >> 31)) >>> 0; for (let b = 0; b < 4; b++) out[(k * 4 + b) * n + i] = (z >>> (8 * b)) & 255; }));
  return brotliCompressSync(out, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: out.length } });
}
export function unpack(file, price = PRICE, volume = VOLUME) {
  const raw = brotliDecompressSync(file), size = raw.readUInt32LE(raw.length - 4), n = (raw.length - 4 - size) / 20, out = new Float64Array(n * 5), at = (k, i) => { let z = 0; for (let b = 0; b < 4; b++) z += raw[(k * 4 + b) * n + i] * 2 ** (8 * b); return z % 2 ? -(z + 1) / 2 : z / 2; };
  for (let i = 0, before = 0; i < n; i++) {
    const o = before + at(0, i), c = o + at(3, i);
    out.set([o / price, (Math.max(o, c) + at(1, i)) / price, (Math.min(o, c) - at(2, i)) / price, c / price, at(4, i) / volume], i * 5);
    before = c;
  }
  for (const [i, ...row] of JSON.parse(raw.subarray(n * 20, n * 20 + size).toString())) out.set(row, i * 5);
  return out;
}
/** lastYear: Dateien späterer Jahre bleiben ungeöffnet */
export async function readMinutes(coin = 'btc', lastYear = Infinity) {
  const dir = dirOf(coin), files = (await readdir(dir)).filter((f) => f.endsWith('.br') && parseInt(f) <= lastYear).sort(), parts = await Promise.all(files.map(async (f) => unpack(await readFile(new URL(f, dir)), COINS[coin][2], COINS[coin][3]))), out = new Float64Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

async function load(symbol, from, to) {
  for (let k = 0; ; k++) try {
    const r = await fetch(`https://futures.kraken.com/api/charts/v1/trade/${symbol}/1m?from=${from}&to=${to - 1}`, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`Status ${r.status}`);
    const j = await r.json();
    if (j.more_candles) throw new Error('Antwort unvollständig');
    return j.candles;
  } catch (e) { if (k > 6) throw e; await new Promise((ok) => setTimeout(ok, 1000 * (k + 1))); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const coin = process.argv[2] ?? 'btc', [symbol, , price, volume] = COINS[coin], DIR = dirOf(coin);
  const PER = 2000, last = process.argv[3] ? Date.parse(`${process.argv[3]}T00:00:00Z`) / 1000 : Math.floor(Date.now() / 86_400_000) * 86400, n = (last - FIRST) / 60, out = new Float64Array(n * 5).fill(NaN);
  const todo = Array.from({ length: Math.ceil(n / PER) }, (_, i) => FIRST + i * PER * 60);
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (todo.length) {
      const from = todo.shift();
      for (const c of await load(symbol, from, Math.min(from + PER * 60, last))) {
        const t = c.time / 1000, i = (t - FIRST) / 60, b = [c.open, c.high, c.low, c.close, c.volume].map(Number);
        if (!Number.isInteger(i) || i < 0 || i >= n) continue;
        if (!(b[2] > 0 && b[2] <= Math.min(b[0], b[3]) && b[1] >= Math.max(b[0], b[3]) && b[4] >= 0)) throw new Error(`Unmögliche Kerze ${t}`);
        out.set(b, i * 5);
      }
    }
  }));
  let missing = 0;
  for (let i = 0; i < n; i++) if (Number.isNaN(out[i * 5])) { missing++; if (missing <= 20) console.log('fehlt', new Date((FIRST + i * 60) * 1000).toISOString()); }
  if (missing) throw new Error(`${missing} Minuten fehlen`); // nichts schätzen
  await mkdir(DIR, { recursive: true });
  for (let y = 2022, a = FIRST; a < last; y++) {
    const b = Math.min(last, Date.UTC(y + 1, 0, 1) / 1000);
    await writeFile(new URL(`${y}.br`, DIR), pack(out.subarray((a - FIRST) / 12, (b - FIRST) / 12), price, volume));
    a = b;
  }
  console.log(coin, n, 'Minuten, vollständig');
}
