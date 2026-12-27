# Rechnet die Daytrading-Suche (Regeln am Ende von SPEC.md) ohne Code aus scripts/daytrading.mjs nach. Holt die Minutenkerzen selbst bei Kraken. Braucht numpy.
# python3 scripts/daytrading-gegenprobe.py <Datei von daytrading.mjs> <Ordner für Zwischenablage> [1|2]   Phase 1 holt nichts ab 2025.
import datetime as dt, json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo
import numpy as np
UTC, BERLIN, NY = dt.timezone.utc, ZoneInfo('Europe/Berlin'), ZoneInfo('America/New_York')
T0 = int(dt.datetime(2022, 10, 1, tzinfo=UTC).timestamp()); P = int(sys.argv[3]) if len(sys.argv) > 3 else 1
A, Z = (dt.date(2023, 1, 1), dt.date(2025, 1, 1)) if P == 1 else (dt.date(2025, 1, 1), dt.date(2026, 12, 27))
END = int(dt.datetime(Z.year, Z.month, Z.day, tzinfo=UTC).timestamp()); N = (END - T0) // 60
COINS = {'btc': 'PF_XBTUSD', 'eth': 'PF_ETHUSD', 'sol': 'PF_SOLUSD'}

def minutes(coin):
    path = os.path.join(sys.argv[2], f'{coin}-{P}.npy')
    if os.path.exists(path): return np.load(path)
    m = np.full((N, 4), np.nan)
    old, start = os.path.join(sys.argv[2], f'{coin}-1.npy'), T0
    if P == 2 and os.path.exists(old): x = np.load(old); m[:len(x)] = x; start = T0 + len(x) * 60
    def get(a):
        url = f'https://futures.kraken.com/api/charts/v1/trade/{COINS[coin]}/1m?from={a}&to={min(a + 1440 * 60, END) - 1}'
        for k in range(8):
            try: j = json.load(urllib.request.urlopen(url, timeout=30)); break
            except Exception: time.sleep(1 + k)
        else: raise RuntimeError(url)
        assert not j['more_candles']
        for c in j['candles']: m[(c['time'] // 1000 - T0) // 60] = [float(c[k]) for k in ('open', 'high', 'low', 'close')]
    with ThreadPoolExecutor(8) as pool: list(pool.map(get, range(start, END, 1440 * 60)))
    assert not np.isnan(m).any()
    np.save(path, m); return m

def group(m, n):  # n Minuten je Kerze: Eröffnung, Hoch, Tief, Schluss
    b = m.reshape(-1, n, 4); return np.stack([b[:, 0, 0], b[:, :, 1].max(1), b[:, :, 2].min(1), b[:, -1, 3]], 1)
def wilder(b):
    prev = b[:-1, 3]; tr = np.maximum.reduce([b[1:, 1] - b[1:, 2], abs(b[1:, 1] - prev), abs(b[1:, 2] - prev)])
    out = np.full(len(b), np.nan); out[20] = tr[:20].mean()
    for i in range(21, len(b)): out[i] = (out[i - 1] * 19 + tr[i - 1]) / 20
    return out
def minute(d, zone, h, mi=0): return (int(dt.datetime(d.year, d.month, d.day, h, mi, tzinfo=zone).timestamp()) - T0) // 60

def leave(m, s, i, end, stop, target=None):  # erste Minute, die Stop oder Ziel berührt
    w = m[i:end]; hit = w[:, 2] <= stop if s > 0 else w[:, 1] >= stop
    a = int(hit.argmax()) if hit.any() else 10**9
    b = 10**9
    if target is not None:
        got = w[:, 1] >= target if s > 0 else w[:, 2] <= target
        if got.any(): b = int(got.argmax())
    if a <= b and a < 10**9: o = w[a, 0]; return i + a + 1, 'stop', min(o, stop) if s > 0 else max(o, stop)
    if b < 10**9: return i + b + 1, 'target', target
    return end, 'time', w[-1, 3]

RATES = {}
def funding(coin, s, i, until, entry):  # Dollar je Coin, minutenweise
    if P == 1: return entry * 0.0003 * (until - i) / 1440
    if coin not in RATES:
        j = json.load(urllib.request.urlopen(f'https://futures.kraken.com/derivatives/api/v3/historical-funding-rates?symbol={COINS[coin]}', timeout=30))
        RATES[coin] = {(int(dt.datetime.fromisoformat(x['timestamp'].replace('Z', '+00:00')).timestamp()) - T0) // 3600: x['fundingRate'] for x in j['rates']}
    return sum(s * RATES[coin][k // 60] / 60 if k // 60 in RATES[coin] else entry * 0.0003 / 1440 for k in range(i, until))
def result(coin, s, i, entry, stop, end):
    until, how, price = end; risk = abs(entry - stop); gross = s * (price - entry) / risk
    cost = (entry + price) * 0.0007 + funding(coin, s, i, until, entry)
    return dict(coin=coin, side='long' if s > 0 else 'short', at=T0 + i * 60, until=T0 + until * 60, entry=entry, stop=stop, price=price, how=how, gross=gross, net=gross - cost / risk)

def play(coin):
    m = minutes(coin); q = group(m, 15); day = group(m, 1440); atr = wilder(day); res = {k: [] for k in '12345'}
    d = A
    while d < Z:
        n = (d - dt.date(2022, 10, 1)).days; five, nine, eleven = minute(d, BERLIN, 17), minute(d, BERLIN, 21), minute(d, BERLIN, 23)
        o, a, wide = day[n, 0], atr[n - 1], day[n - 1, 1] - day[n - 1, 2]; b = minute(d, NY, 9, 30); hour = m[b:b + 60]; H, L = hour[:, 1].max(), hour[:, 2].min()
        close = lambda k: q[k - 1, 3]  # k: Viertelstunde, zu deren Beginn der Kurs bekannt ist
        def sign(x, lim): return 1 if x > lim + 1e-9 else -1 if x < -lim - 1e-9 else 0  # genau an der Grenze zählt nicht
        cond = {'1': lambda k: sign(close(k) - o, wide / 2),
                '2': lambda k: 0 if d.weekday() > 4 or k * 15 <= b + 60 else 1 if close(k) > H else -1 if close(k) < L else 0,
                '3': lambda k: sign(close(k) - o, a / 2),
                '4': lambda k: -sign(close(k) - close(k - 16), a)}
        for idea, now in cond.items():
            for i in ([five] if idea == '3' else range(five, nine + 1, 15)):
                k = i // 15; s = now(k)
                if s == 0 or (idea != '3' and now(k - 1) == s): continue
                entry = m[i, 0]; stop = (L if s > 0 else H) if idea == '2' else entry - s * a / 2; target = (close(k) + close(k - 16)) / 2 if idea == '4' else None
                if s * (entry - stop) / entry >= 0.01 and (target is None or s * (target - entry) > 0): res[idea].append(result(coin, s, i, entry, stop, leave(m, s, i, eleven, stop, target)))
                break
        d += dt.timedelta(1)
    h = group(m, 240); r = wilder(h); e = np.full(len(h), np.nan); e[199] = h[:200, 3].mean()
    for i in range(200, len(h)): e[i] = e[i - 1] + (h[i, 3] - e[i - 1]) * 2 / 201
    k = (A - dt.date(2022, 10, 1)).days * 6  # k: Beginn der Kerze k ist der Schluss von k-1
    while k < len(h):
        c = h[k - 1, 3]; up, lo = h[k - 21:k - 1, 1].max(), h[k - 21:k - 1, 2].min(); s = 1 if c > up and c > e[k - 1] else -1 if c < lo and c < e[k - 1] else 0
        entry = m[k * 240, 0] if k < len(h) else 0; stop = entry - s * 2 * r[k - 1]
        if s == 0 or s * (entry - stop) / entry < 0.01: k += 1; continue
        x = k + 1  # erste Kerzengrenze nach dem Einstieg, an der die Marke gerissen ist
        while x < len(h) and not ((h[x - 1, 3] < h[x - 11:x - 1, 2].min()) if s > 0 else (h[x - 1, 3] > h[x - 11:x - 1, 1].max())): x += 1
        end = leave(m, s, k * 240, x * 240, stop)
        if end[1] == 'time' and x < len(h): end = (x * 240, 'trail', m[x * 240, 0])
        res['5'].append(result(coin, s, k * 240, entry, stop, end)); k = -(-end[0] // 240)
    return res

mine = {k: [] for k in '12345'}
with ThreadPoolExecutor(3) as pool: list(pool.map(minutes, COINS))
for c in COINS:
    for k, v in play(c).items(): mine[k] += v
other = json.load(open(sys.argv[1])); bad = 0
for k in other:
    a, b = mine[k], other[k]; diff = [(x, y) for x, y in zip(a, b) if any(x[f] != y[f] for f in ('coin', 'side', 'at', 'until', 'how')) or any(abs(x[f] - y[f]) > 1e-6 * max(1, abs(x[f])) for f in ('entry', 'stop', 'price', 'gross', 'net'))]
    bad += len(diff) + abs(len(a) - len(b)); y = lambda t: dt.datetime.fromtimestamp(t['at'], UTC).year; total = lambda l: round(float(sum(t['net'] for t in l)), 2)
    print('Idee', k, 'Trades', len(a), 'gegen', len(b), 'abweichend', len(diff), '| Summe nach Kosten', total(a), A.year, total([t for t in a if y(t) == A.year]), A.year + 1, total([t for t in a if y(t) == A.year + 1]), *(f'{c} {total([t for t in a if t["coin"] == c])}' for c in COINS), 'ohne 3 beste', total(sorted(a, key=lambda t: -t['net'])[3:]))
    if diff: print(diff[0])
print('ALLES GLEICH' if not bad else f'{bad} UNTERSCHIEDE'); sys.exit(bool(bad))
