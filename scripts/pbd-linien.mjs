// Linien von gestern (POC, VAH, VAL, Form) und die 15-Minuten-Kerzen von gestern und heute, BTC bei Kraken Futures (PF_XBTUSD).
// Schreibt public/data/pbd.json (nicht im Repo). Im Browser sind die Kerzen nicht abrufbar (keine CORS-Freigabe).
// Jeder Lauf rechnet „gestern“ (Tag ab 0 Uhr UTC) neu. Ein ausgefallener Lauf nach Mitternacht holt sich so von selbst nach.
// Schreibt auch public/data/pbd-14.json: die 15-Minuten-Kerzen der letzten 14 Tage für die Retest-Tests im Journal.
// Fehlt eine Minute, gibt es keine Linien. Fehlende Kerzen bleiben weg, nichts wird geschätzt.
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { linesOf, profile, valueArea } from '../src/pbd.ts';

const LIVE = 'https://bendiix97.github.io/trading-app/data/pbd.json', CHARTS = 'https://futures.kraken.com/api/charts/v1/trade/PF_XBTUSD';
const DAY = 86400, READY = 120; // READY: Sekunden nach Kerzenschluss, bis eine Kerze als fertig gilt

async function load(url) {
  for (let k = 0; ; k++) try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; trade-check-linien)' } });
    if (!r.ok) throw new Error(`Status ${r.status}`);
    return await r.json();
  } catch (e) { if (k > 2) throw e; await new Promise((ok) => setTimeout(ok, 2000 * (k + 1))); }
}
/** Fertige, geprüfte Kerzen von from bis vor to, sortiert und ohne Doppelte. */
export function candles(j, step, from, to, now) {
  if (!Array.isArray(j?.candles) || j.more_candles) throw new Error('Antwort unvollständig');
  const all = new Map();
  for (const c of j.candles) {
    const b = { t: c.time / 1000, o: +c.open, h: +c.high, l: +c.low, c: +c.close, v: +c.volume };
    if (b.t < from || b.t >= to || b.t + step + READY > now) continue;
    if (b.t % step || !(b.l > 0 && b.l <= Math.min(b.o, b.c) && b.h >= Math.max(b.o, b.c) && b.h < Infinity && b.v >= 0 && b.v < Infinity)) throw new Error(`Unmögliche Kerze ${b.t}`);
    all.set(b.t, b);
  }
  return [...all.values()].sort((a, b) => a.t - b.t);
}
/** Dieselbe Rechnung wie im Backtest: 50 Stufen, 70 %. null, wenn eine Minute fehlt. */
export function linesOfDay(minutes) {
  if (minutes.length !== 1440) return null;
  const high = Math.max(...minutes.map((b) => b.h)), low = Math.min(...minutes.map((b) => b.l));
  return high > low ? linesOf(minutes[0].o, high, low, valueArea(profile(minutes))) : null;
}
export async function collect(nowMs, get = load) {
  const now = nowMs / 1000, today = Math.floor(now / DAY) * DAY, day = today - DAY;
  try {
    const [m, q] = await Promise.all([get(`${CHARTS}/1m?from=${day}&to=${today - 1}`), get(`${CHARTS}/15m?from=${day}&to=${Math.floor(now)}`)]);
    const minutes = candles(m, 60, day, today, now), bars = candles(q, 900, day, now, now);
    return { run: nowMs, checked: nowMs, day: day * 1000, missing: 1440 - minutes.length, lines: linesOfDay(minutes), bars: bars.map((b) => [b.t * 1000, b.o, b.h, b.l, b.c, b.v]) };
  } catch (e) {
    console.warn(`Linien: ${e.message}. Nehme den letzten veröffentlichten Stand.`);
    try { const old = await get(LIVE); if (old?.checked && old.day && Array.isArray(old.bars)) return { ...old, run: nowMs }; } catch { /* auch nicht erreichbar */ }
    return null; // keine Datei: Die App zeigt „keine aktuellen Daten“
  }
}
/** Kerzen der letzten 14 Tage. Fällt Kraken aus, bleibt der letzte veröffentlichte Stand samt seinem Alter. */
export async function history(nowMs, get = load) {
  const now = nowMs / 1000, from = Math.floor(now / DAY) * DAY - 14 * DAY;
  try {
    const bars = candles(await get(`${CHARTS}/15m?from=${from}&to=${Math.floor(now)}`), 900, from, now, now);
    return { checked: nowMs, bars: bars.map((b) => [b.t * 1000, b.o, b.h, b.l, b.c]) };
  } catch (e) {
    console.warn(`Kerzen der letzten 14 Tage: ${e.message}. Nehme den letzten veröffentlichten Stand.`);
    try { const old = await get(LIVE.replace('pbd.json', 'pbd-14.json')); if (old?.checked && Array.isArray(old.bars)) return old; } catch { /* auch nicht erreichbar */ }
    return null;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const past = await history(Date.now());
  if (past) {
    await mkdir('public/data', { recursive: true });
    await writeFile('public/data/pbd-14.json', JSON.stringify(past));
    console.log('Kerzen der letzten 14 Tage', past.bars.length);
  }
  const data = await collect(Date.now());
  if (data) {
    await mkdir('public/data', { recursive: true });
    await writeFile('public/data/pbd.json', JSON.stringify(data));
    console.log(new Date(data.day).toISOString().slice(0, 10), JSON.stringify(data.lines), 'fehlende Minuten', data.missing, 'Kerzen', data.bars.length, 'geprüft', new Date(data.checked).toISOString());
  }
}
