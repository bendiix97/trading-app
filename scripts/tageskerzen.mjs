// Schreibt die Tageskerzen der Kraken Perps und das Funding je Tag (nur Bitcoin und Ethereum, letztes Jahr) nach public/data/trend.json. Im Browser sind sie nicht abrufbar (kein CORS).
// Vergangenheit: aus dem festen Archiv public/kerzen (dieselben Kerzen wie im Backtest). Neue Tage: Krakens eigene Tageskerzen.
// Läuft in GitHub Actions vor jedem Bau. Fällt Kraken aus, bleibt der letzte veröffentlichte Stand samt altem Datum.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const LIVE = 'https://bendiix97.github.io/trading-app/data/trend.json';
const DAY = 86400, HOUR = 3600, OVERLAP = 10, READY = 300; // READY: Sekunden nach Tagesschluss, bis die Kerze als fertig gilt
const COINS = { btc: ['PF_XBTUSD', 1], eth: ['PF_ETHUSD', 1], sol: ['PF_SOLUSD', 2] };

/** Stundenkerzen eines Archivstücks: [Beginn, Eröffnung, Hoch, Tief, Schluss] */
export function readHours(j) {
  const k = 10 ** j.digits, out = [];
  let before = j.start;
  for (let i = 0; i < j.d.length; i += 4) {
    const o = before + j.d[i], c = o + j.d[i + 1];
    out.push([j.t + (i / 4) * HOUR, o / k, (Math.max(o, c) + j.d[i + 2]) / k, (Math.min(o, c) - j.d[i + 3]) / k, c / k]);
    before = c;
  }
  return out;
}
/** Tage nach UTC. Angefangene Tage fallen weg, eine fehlende Stunde ist erlaubt (Kontraktwechsel am 23.03.2022). */
export function toDays(hours) {
  const days = new Map();
  for (const h of [...hours].sort((a, b) => a[0] - b[0])) {
    const t = Math.floor(h[0] / DAY) * DAY, d = days.get(t);
    if (!d) days.set(t, { t, o: h[1], h: h[2], l: h[3], c: h[4], n: 1 });
    else { d.h = Math.max(d.h, h[2]); d.l = Math.min(d.l, h[3]); d.c = h[4]; d.n++; }
  }
  return [...days.values()].filter((d) => d.n >= 23).map(({ n, ...d }) => d);
}
/** Hängt Krakens Tageskerzen an. Die gemeinsamen Tage müssen übereinstimmen, Lücken sind ein Fehler. */
export function join(past, candles, now) {
  const own = new Map(past.map((d) => [d.t, d])), last = past.at(-1).t, all = [...past];
  let same = 0;
  for (const x of candles) {
    const d = { t: x.time / 1000, o: Number(x.open), h: Number(x.high), l: Number(x.low), c: Number(x.close) };
    if (![d.o, d.h, d.l, d.c].every((v) => Number.isFinite(v) && v > 0) || d.h < Math.max(d.o, d.c) || d.l > Math.min(d.o, d.c)) throw new Error('Kerze unmöglich');
    if (d.t + DAY + READY > now) continue; // läuft noch
    const old = own.get(d.t);
    if (old) {
      if (['o', 'h', 'l', 'c'].some((k) => Math.abs(old[k] / d[k] - 1) > 0.001)) throw new Error(`Kerze ${new Date(d.t * 1000).toISOString().slice(0, 10)} passt nicht zum Archiv`);
      same++;
    } else if (d.t > last) all.push(d);
  }
  if (same < 3) throw new Error('Kein Anschluss an das Archiv');
  return whole(all);
}
function whole(days) {
  days.forEach((d, i) => { if (i && d.t - days[i - 1].t !== DAY) throw new Error(`Lücke vor ${new Date(d.t * 1000).toISOString().slice(0, 10)}`); });
  return days;
}
/** Kompakt wie im Archiv: Abstand zum vorigen Schluss, Körper, Docht oben, Docht unten */
export function pack(days, digits) {
  const k = 10 ** digits, w = (v) => Math.round(v * k), start = w(days[0].o);
  let before = start;
  return { t: days[0].t, start, digits, d: days.flatMap((x) => { const o = w(x.o), c = w(x.c), r = [o - before, c - o, w(x.h) - Math.max(o, c), Math.min(o, c) - w(x.l)]; before = c; return r; }) };
}

/** Funding je UTC-Tag: Summe in Dollar je Coin (positiv: Long zahlt) und Zahl der Stunden, die Kraken dafür liefert. */
export function fundingDays(j) {
  const days = new Map();
  for (const r of j.rates) {
    const at = Date.parse(r.timestamp) / 1000, t = Math.floor(at / DAY) * DAY;
    if (!Number.isFinite(at) || !Number.isFinite(r.fundingRate)) throw new Error('Funding unlesbar');
    const d = days.get(t) ?? days.set(t, new Map()).get(t);
    d.set(at, r.fundingRate);
  }
  if (!days.size) throw new Error('Funding fehlt');
  return [...days].sort((a, b) => a[0] - b[0]).map(([t, d]) => [t, Number([...d.values()].reduce((a, b) => a + b, 0).toFixed(6)), d.size]);
}

const file = (name) => readFile(new URL(`../public/kerzen/${name}`, import.meta.url), 'utf8').then(JSON.parse);
export async function archive(coin) {
  const n = (await file('index.json'))[coin];
  const hours = new Map((await Promise.all(Array.from({ length: n }, (_, i) => file(`${coin}-${i}.json`)))).flatMap(readHours).map((h) => [h[0], h]));
  return whole(toDays(hours.values()));
}
async function load(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; trade-check-kerzen)' } });
  if (!r.ok) throw new Error(`Status ${r.status}`);
  return r.json();
}
export async function collect(nowMs, get = load) {
  const now = nowMs / 1000, entries = Object.entries(COINS), past = await Promise.all(entries.map(([c]) => archive(c)));
  const previous = async () => { try { const old = await get(LIVE); return old?.checked && old.coins?.btc && old.funding ? old : null; } catch { return null; } };
  const funding = {};
  for (const c of ['btc', 'eth']) {
    try { funding[c] = fundingDays(await get(`https://futures.kraken.com/derivatives/api/v3/historical-funding-rates?symbol=${COINS[c][0]}`)); } catch (e) {
      console.warn(`Funding ${c}: ${e.message}. Nehme den letzten veröffentlichten Stand.`);
      funding[c] = (await previous())?.funding[c] ?? [];
    }
  }
  const out = (checked, days) => ({ checked, funding, coins: Object.fromEntries(entries.map(([c, [, digits]], i) => [c, pack(days[i], digits)])) });
  try {
    return out(nowMs, await Promise.all(entries.map(async ([, [symbol]], i) => {
      const candles = [];
      for (let from = past[i].at(-1).t - OVERLAP * DAY; ;) {
        const j = await get(`https://futures.kraken.com/api/charts/v1/trade/${symbol}/1d?from=${from}`);
        candles.push(...j.candles);
        if (!j.more_candles || !j.candles.length) return join(past[i], candles, now);
        from = j.candles.at(-1).time / 1000 + DAY;
      }
    })));
  } catch (e) {
    console.warn(`Tageskerzen: ${e.message}. Nehme den letzten veröffentlichten Stand.`);
    return (await previous()) ?? out((Math.min(...past.map((d) => d.at(-1).t)) + DAY) * 1000, past); // sonst nur das Archiv, mit dessen Datum
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await collect(Date.now());
  await mkdir('public/data', { recursive: true });
  await writeFile('public/data/trend.json', JSON.stringify(data));
  for (const [c, x] of Object.entries(data.coins)) console.log(c, x.d.length / 4, 'Tage bis', new Date((x.t + (x.d.length / 4 - 1) * DAY) * 1000).toISOString().slice(0, 10), 'geprüft', new Date(data.checked).toISOString());
}
