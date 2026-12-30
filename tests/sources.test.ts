import { afterEach, describe, expect, it, vi } from 'vitest';
import { change24h, last24h, fetchJson, fetchPatiently, freshness, isDue, parsers, SOURCES, unused } from '../src/sources';

const now = Date.UTC(2026, 11, 26, 10, 41);
const ticker = { error: [], result: { XXBTZEUR: { c: ['45821.6', '1'], o: '46599.9' }, XETHZEUR: { c: ['1464.78', '1'], o: '1484.73' }, SOLEUR: { c: ['56.24', '1'] } } };

describe('Parser', () => {
  it('Kraken-Kurse', () => expect(parsers.ticker('eur')(ticker)).toEqual({ btc: 45821.6, eth: 1464.78, sol: 56.24 }));
  it('Dollar-Kurse sind eigene Paare, kein Ersatz durch Euro', () => {
    expect(parsers.ticker('usd')({ error: [], result: { XXBTZUSD: { c: ['49310.7'] }, XETHZUSD: { c: ['1577.7'] }, SOLUSD: { c: ['60.5'] } } })).toEqual({ btc: 49310.7, eth: 1577.7, sol: 60.5 });
    expect(() => parsers.ticker('usd')(ticker)).toThrow();
  });
  it('fehlt ein Coin, gilt keiner', () => expect(() => parsers.ticker('eur')({ error: [], result: { ...ticker.result, SOLEUR: undefined } })).toThrow());
  it('Handelsvorgaben je Coin, fehlt einer: Fehler', () => {
    const p = (ordermin: string) => ({ ordermin, margin_stop: 40 });
    const result = { XXBTZEUR: p('0.00006'), XETHZEUR: p('0.002'), SOLEUR: p('0.05'), XXBTZUSD: p('0.00006'), XETHZUSD: p('0.002'), SOLUSD: p('0.05') };
    expect(parsers.limits({ error: [], result }).sol.usd).toEqual({ minVolume: 0.05, marginStop: 40 });
    expect(() => parsers.limits({ error: [], result: { ...result, SOLEUR: undefined } })).toThrow();
  });
  it('Kraken-Fehler trotz Status 200', () => expect(() => parsers.ticker('eur')({ error: ['EGeneral:Too many requests'] })).toThrow());
  it('Kerzen: Zeit und Eröffnung', () =>
    expect(parsers.candles({ error: [], result: { XXBTZEUR: [[100, '5', '6', '4', '5.5', '5', '1', 1]], last: 100 } })).toEqual([[100, 5]]));
  it('Marktkapitalisierung', () =>
    expect(parsers.global({ data: { btc_dominance: 55.4, last_updated: '2026-12-26T10:43:59.999Z', quote: { USD: { total_market_cap: 1.78e12 } } } }))
      .toEqual({ marketCap: 1.78e12, dominance: 55.4, time: Date.parse('2026-12-26T10:43:59.999Z') }));
  it('Angst & Gier', () =>
    expect(parsers.fearGreed({ data: { value: 12, update_time: '2026-12-26T10:38:10.026Z', value_classification: 'Extreme fear' } }))
      .toEqual({ value: 12, label: 'Extreme fear', time: Date.parse('2026-12-26T10:38:10.026Z') }));
  it('Altcoin-Saison', () =>
    expect(parsers.altSeason({ data: { altcoin_index: 37, snapshot_time: '2026-12-26T10:36:40Z' } }).value).toBe(37));
  it.each([null, {}, { data: null }, { data: { value: null } }, { data: { value: 130, update_time: '2026-12-26T10:38:10Z' } },
    { data: { value: 12, update_time: 'kaputt' } }, '<html>'])('lehnt Unsinn ab: %j', (j) => {
    const { bars, futures, ticker: prices, ...rest } = parsers;
    for (const p of [...Object.values(rest), prices('usd'), prices('eur'), bars('btc', 'eur'), bars('sol', 'usd'), futures('btc'), futures('eth')]) expect(() => p(j)).toThrow();
  });
  it('lehnt Kurs 0 und leeren Kurs ab', () => {
    for (const c of ['0', '', 'NaN']) expect(() => parsers.ticker('eur')({ error: [], result: { ...ticker.result, XXBTZEUR: { c: [c] } } })).toThrow();
  });
});

describe('change24h', () => {
  const t = now / 1000 - 86400;
  it('vergleicht mit der Kerze von vor 24 Stunden', () => expect(change24h(110, [[t - 300, 90], [t, 100], [t + 300, 120]], now)).toBeCloseTo(10));
  it('ohne passende Kerze kein Wert', () => {
    expect(change24h(110, [[t - 7200, 100]], now)).toBeNull();
    expect(change24h(110, [[t + 300, 100]], now)).toBeNull();
    expect(change24h(110, [], now)).toBeNull();
  });
});

describe('last24h', () => {
  const end = now / 1000;
  const day = Array.from({ length: 400 }, (_, i): [number, number] => [end - (399 - i) * 300, 100 + i]);
  it('nur die letzten 24 Stunden', () => expect(last24h(day, now)).toHaveLength(289));
  it('Lücke, veraltet oder zu kurz: keine Linie', () => {
    expect(last24h(day.filter((_, i) => i < 200 || i > 220), now)).toEqual([]);
    expect(last24h(day, now + 3_600_000)).toEqual([]);
    expect(last24h(day.slice(-100), now)).toEqual([]);
    expect(last24h([], now)).toEqual([]);
  });
});

describe('freshness', () => {
  const max = 120_000;
  it('frisch, alt, fehlend, letzter Abruf fehlgeschlagen', () => {
    expect(freshness({ time: now - 1000, failed: false }, max, now)).toBe('fresh');
    expect(freshness({ time: now - max - 1, failed: false }, max, now)).toBe('stale');
    expect(freshness({ time: now - 1000, failed: true }, max, now)).toBe('stale');
    expect(freshness({ time: null, failed: true }, max, now)).toBe('missing');
  });
});

describe('fetchJson', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('meldet Statusfehler', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 429 }));
    await expect(fetchJson('https://x')).rejects.toThrow('429');
  });
  it('bricht nach 10 Sekunden ab', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_u: string, o: RequestInit) => new Promise((_r, rej) => o.signal!.addEventListener('abort', () => rej(new Error('abort')))));
    const p = expect(fetchJson('https://x')).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(10_001);
    await p;
  });
});

describe('fetchPatiently', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  const run = async (codes: number[]) => {
    vi.useFakeTimers();
    const f = vi.fn(async () => new Response('{"a":1}', { status: codes.shift() ?? 200 }));
    vi.stubGlobal('fetch', f);
    const p = fetchPatiently('https://x').then((v) => ({ v }), (e: Error) => ({ e: e.message }));
    await vi.advanceTimersByTimeAsync(60_000);
    return { out: await p, calls: f.mock.calls.length };
  };
  it('wartet bei 429 und versucht es erneut', async () => expect(await run([429, 429])).toEqual({ out: { v: { a: 1 } }, calls: 3 }));
  it('gibt nach drei Wiederholungen auf', async () => expect(await run([429, 429, 429, 429])).toEqual({ out: { e: 'Status 429' }, calls: 4 }));
  it('wiederholt andere Fehler nicht', async () => expect((await run([500])).calls).toBe(1));
});

describe('isDue', () => {
  const s = { lastTry: 0, fetched: 0, failed: false };
  it('lädt frische Werte auch nach Neustart nicht sofort neu', () => {
    expect(isDue({ ...s, fetched: now - 60_000 }, 300_000, false, now)).toBe(false);
    expect(isDue({ ...s, fetched: now - 300_000 }, 300_000, false, now)).toBe(true);
    expect(isDue(s, 300_000, false, now)).toBe(true);
  });
  it('Knopf: nach 30 Sekunden neu, nach Fehler sofort', () => {
    expect(isDue({ ...s, fetched: now - 10_000 }, 300_000, true, now)).toBe(false);
    expect(isDue({ ...s, fetched: now - 31_000 }, 300_000, true, now)).toBe(true);
    expect(isDue({ lastTry: now - 4000, fetched: now - 10_000, failed: true }, 300_000, true, now)).toBe(true);
  });
  it('nach Fehler automatisch erst nach 30 Sekunden', () => {
    expect(isDue({ lastTry: now - 10_000, fetched: 0, failed: true }, 300_000, false, now)).toBe(false);
    expect(isDue({ lastTry: now - 31_000, fetched: 0, failed: true }, 300_000, false, now)).toBe(true);
  });
});

describe('Währung', () => {
  it('geladen wird nur die gewählte', () => {
    const ids = Object.keys(SOURCES);
    const eur = ids.filter((i) => !unused('eur', i)), usd = ids.filter((i) => !unused('usd', i));
    for (const i of ['ticker', 'solCandles', 'btcCandles', 'eth1d']) { expect(eur).toContain(i); expect(usd).not.toContain(i); expect(usd).toContain(`${i}Usd`); expect(eur).not.toContain(`${i}Usd`); }
    for (const i of ['limits', 'btcFutures', 'global', 'fearGreed', 'calendar']) { expect(eur).toContain(i); expect(usd).toContain(i); }
  });
  it('Adresse passt zu Coin und Währung', () => { expect(SOURCES.sol1hUsd.url).toContain('pair=SOLUSD&interval=60'); expect(SOURCES.btc1d.url).toContain('pair=XBTEUR&interval=1440'); });
});

describe('Kraken Futures', () => {
  const j = { product_id: 'PF_XBTUSD', relative_funding_rate: 2.9985375e-6, openInterest: 2337.6, time: 1798291672891 };
  it('Prozent je Stunde', () => expect(parsers.futures('btc')(j).funding).toBeCloseTo(0.00029985, 8));
  it('Fremdes fällt auf', () => { for (const x of [{ ...j, product_id: 'X' }, { ...j, product_id: 'PF_ETHUSD' }, { ...j, relative_funding_rate: undefined }, { ...j, openInterest: 0 }]) expect(() => parsers.futures('btc')(x)).toThrow(); });
});
