// Linien von gestern (POC, VAH, VAL, Form) für BTC/EUR an Krakens Spotmarkt. Bitcoin-Futures in Euro gibt es bei Kraken nicht, umgerechnet wird nichts.
// Schreibt public/data/linien-eur.json (nicht im Repo), gleicher Aufbau wie pbd.json, aber ohne Kerzen: Die lädt die App direkt.
// Grundlage sind alle einzelnen Trades des Tages (ab 0 Uhr UTC), gleiche Regeln wie in Dollar: 50 Stufen, 70 %.
// Die Nummern der Trades laufen durch. Fehlt eine, gibt es keine Linien, nichts wird geschätzt.
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { DAY, LEVELS, linesOf, valueArea } from '../src/pbd.ts';

const LIVE = 'https://bendiix97.github.io/trading-app/data/linien-eur.json', TRADES = 'https://api.kraken.com/0/public/Trades?pair=XBTEUR&count=1000&since=';
const FULL = 1000, MAX_PAGES = 500, READY = 120; // READY: Sekunden nach Mitternacht, bis der Tag als fertig gilt
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function load(url) {
  for (let k = 0; ; k++) try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; trade-check-linien)' } });
    if (!r.ok) throw new Error(`Status ${r.status}`);
    const j = await r.json();
    if (j.error?.length) throw new Error(j.error.join(', ')); // auch „Too many requests“ kommt so
    return j;
  } catch (e) { if (k > 3 || e.message === 'Status 404') throw e; await wait(3000 * (k + 1)); } // 404: noch nie veröffentlicht
}
/** Alle Trades von from bis vor to als [Preis, Menge]. null, wenn einer fehlt. */
export async function tradesOf(from, to, get = load, pause = 300) {
  const out = [];
  let since = String(BigInt(from) * 1_000_000_000n - 1n), last = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = (await get(TRADES + since)).result, list = r?.XXBTZEUR;
    if (!Array.isArray(list) || !/^\d{16,20}$/.test(r.last)) throw new Error('Trades: unerwarteter Aufbau');
    for (const t of list) {
      const [price, size, time, id] = [Number(t[0]), Number(t[1]), t[2], t[6]];
      if (!(price > 0 && price < Infinity && size > 0 && size < Infinity && time >= from && Number.isInteger(id))) throw new Error('Trades: unmöglicher Wert');
      if (id <= last) continue; // schon auf der Seite davor
      if (last && id !== last + 1) return null;
      last = id;
      if (time >= to) return out;
      out.push([price, size]);
    }
    if (list.length < FULL) return out;
    if (r.last === since) throw new Error('Trades: Kraken liefert nicht weiter');
    since = r.last;
    await wait(pause);
  }
  throw new Error('Trades: zu viele Seiten');
}
/** Volumen je Preisstufe aus echten Trades, sonst dieselbe Rechnung wie in Dollar. */
export function linesOfTrades(trades) {
  let high = -Infinity, low = Infinity;
  for (const [p] of trades) { high = Math.max(high, p); low = Math.min(low, p); }
  if (!(high > low)) return null;
  const volumes = Array(LEVELS).fill(0), size = (high - low) / LEVELS;
  for (const [p, v] of trades) volumes[Math.max(0, Math.min(LEVELS - 1, Math.floor((high - p) / size)))] += v;
  return linesOf(trades[0][0], high, low, valueArea(volumes));
}
export async function collect(nowMs, get = load, pause = 300) {
  const now = nowMs / 1000, today = Math.floor(now / DAY) * DAY, day = today - DAY;
  let old = null;
  try { const j = await get(LIVE); if (j?.checked && j.day) old = { ...j, run: nowMs }; } catch { /* noch nie veröffentlicht oder nicht erreichbar */ }
  if (old?.day === day * 1000 && old.lines) return old; // ein fertiger Tag ändert sich nicht mehr
  if (now < today + READY) return old;
  try {
    const trades = await tradesOf(day, today, get, pause);
    return { run: nowMs, checked: nowMs, day: day * 1000, missing: 0, lines: trades?.length ? linesOfTrades(trades) : null, bars: [] };
  } catch (e) {
    console.warn(`Linien in Euro: ${e.message}. Nehme den letzten veröffentlichten Stand.`);
    return old; // sonst keine Datei: Die App zeigt „keine aktuellen Daten“
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await collect(Date.now());
  if (data) {
    await mkdir('public/data', { recursive: true });
    await writeFile('public/data/linien-eur.json', JSON.stringify(data));
    console.log('BTC/EUR', new Date(data.day).toISOString().slice(0, 10), JSON.stringify(data.lines), 'geprüft', new Date(data.checked).toISOString());
  }
}
