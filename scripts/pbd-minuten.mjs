// Minutenkerzen von Kraken Futures (PF_XBTUSD) ab 1.10.2022 für Tests, je Jahr eine gepackte Datei in daten/minuten (nicht Teil der App).
// Neu holen: NODE_USE_ENV_PROXY=1 node scripts/pbd-minuten.mjs   Lesen: readMinutes(), Float64 je Minute: Eröffnung, Hoch, Tief, Schluss, Volumen.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';
export const FIRST = Date.UTC(2022, 9, 1) / 1000; // Beginn der Daten
const DIR = new URL('../daten/minuten/', import.meta.url), PRICE = 10, VOLUME = 1e4;

/** Ganze Zahlen (Preise auf 0,1, Volumen auf 0,0001) als Abstände, Spalte für Spalte, Byte für Byte, dann Brotli. Die wenigen Minuten mit krummen Werten stehen genau am Ende. */
export function pack(data) {
  const n = data.length / 5, cols = Array.from({ length: 5 }, () => new Int32Array(n)), exact = [];
  const whole = (v, k) => { const w = Math.round(v * k); if (!Number.isFinite(w) || Math.abs(w) > 1e9) throw new Error(`Wert passt nicht: ${v}`); return w; };
  let before = 0;
  for (let i = 0; i < n; i++) {
    const [o, h, l, c] = data.subarray(i * 5, i * 5 + 4).map((v) => whole(v, PRICE));
    [o - before, h - Math.max(o, c), Math.min(o, c) - l, c - o, whole(data[i * 5 + 4], VOLUME)].forEach((v, k) => { cols[k][i] = v; });
    before = c;
    const row = [...data.subarray(i * 5, i * 5 + 5)];
    if (row.some((v, k) => { const w = v * (k < 4 ? PRICE : VOLUME); return Math.abs(w - Math.round(w)) > 1e-3; })) exact.push([i, ...row]);
  }
  const tail = Buffer.from(JSON.stringify(exact)), out = Buffer.alloc(n * 20 + tail.length + 4);
  tail.copy(out, n * 20);
  out.writeUInt32LE(tail.length, out.length - 4);
  cols.forEach((col, k) => col.forEach((v, i) => { const z = ((v << 1) ^ (v >> 31)) >>> 0; for (let b = 0; b < 4; b++) out[(k * 4 + b) * n + i] = (z >>> (8 * b)) & 255; }));
  return brotliCompressSync(out, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: out.length } });
}
export function unpack(file) {
  const raw = brotliDecompressSync(file), size = raw.readUInt32LE(raw.length - 4), n = (raw.length - 4 - size) / 20, out = new Float64Array(n * 5), at = (k, i) => { let z = 0; for (let b = 0; b < 4; b++) z += raw[(k * 4 + b) * n + i] * 2 ** (8 * b); return z % 2 ? -(z + 1) / 2 : z / 2; };
  for (let i = 0, before = 0; i < n; i++) {
    const o = before + at(0, i), c = o + at(3, i);
    out.set([o / PRICE, (Math.max(o, c) + at(1, i)) / PRICE, (Math.min(o, c) - at(2, i)) / PRICE, c / PRICE, at(4, i) / VOLUME], i * 5);
    before = c;
  }
  for (const [i, ...row] of JSON.parse(raw.subarray(n * 20, n * 20 + size).toString())) out.set(row, i * 5);
  return out;
}
export async function readMinutes() {
  const files = (await readdir(DIR)).filter((f) => f.endsWith('.br')).sort(), parts = await Promise.all(files.map(async (f) => unpack(await readFile(new URL(f, DIR))))), out = new Float64Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

async function load(from, to) {
  for (let k = 0; ; k++) try {
    const r = await fetch(`https://futures.kraken.com/api/charts/v1/trade/PF_XBTUSD/1m?from=${from}&to=${to - 1}`, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`Status ${r.status}`);
    const j = await r.json();
    if (j.more_candles) throw new Error('Antwort unvollständig');
    return j.candles;
  } catch (e) { if (k > 6) throw e; await new Promise((ok) => setTimeout(ok, 1000 * (k + 1))); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const PER = 2000, last = Math.floor(Date.now() / 86_400_000) * 86400, n = (last - FIRST) / 60, out = new Float64Array(n * 5).fill(NaN);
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
  let missing = 0;
  for (let i = 0; i < n; i++) if (Number.isNaN(out[i * 5])) missing++;
  if (missing) throw new Error(`${missing} Minuten fehlen`); // nichts schätzen
  await mkdir(DIR, { recursive: true });
  for (let y = 2022, a = FIRST; a < last; y++) {
    const b = Math.min(last, Date.UTC(y + 1, 0, 1) / 1000);
    await writeFile(new URL(`${y}.br`, DIR), pack(out.subarray((a - FIRST) / 12, (b - FIRST) / 12)));
    a = b;
  }
  console.log(n, 'Minuten, vollständig');
}
