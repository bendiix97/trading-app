# Rechenkern der Suche über viele Märkte: Kurse in Börsenzeit, Kennzahlen über alle Märkte zusammen. Regeln am Ende von SPEC.md. Nicht Teil der App.
import datetime as dt, glob, os
from zoneinfo import ZoneInfo
import numpy as np
INDEX = ('GRXEUR', 'FRXEUR', 'UKXGBP', 'JPXJPY', 'HKXHKD', 'AUXAUD'); TREND = INDEX + ('XAUUSD', 'XAGUSD', 'WTIUSD')
# Name, Zeitzone, Börsenstart (Minute), Dauer, nötiger Anteil der Minuten, Kosten je Seite
MARKETS = dict(GRXEUR=('DAX', 'Europe/Berlin', 540, 510, 0.9, 0.0001), FRXEUR=('CAC 40', 'Europe/Paris', 540, 510, 0.9, 0.0001), UKXGBP=('FTSE 100', 'Europe/London', 480, 510, 0.9, 0.00012), JPXJPY=('Nikkei', 'Asia/Tokyo', 540, 360, 0.5, 0.0002),
    HKXHKD=('Hang Seng', 'Asia/Hong_Kong', 570, 390, 0.5, 0.00015), AUXAUD=('Australien', 'Australia/Sydney', 600, 360, 0.5, 0.00015), XAUUSD=('Gold', 'America/New_York', 500, 310, 0.9, 0.0001), XAGUSD=('Silber', 'America/New_York', 505, 300, 0.9, 0.0002),
    WTIUSD=('Öl', 'America/New_York', 540, 330, 0.9, 0.0002), USDJPY=('USD/JPY', 'Europe/London', 480, 540, 0.9, 0.0001), EURJPY=('EUR/JPY', 'Europe/London', 480, 540, 0.9, 0.0001))
FX = {m: (n, 'Europe/London', 480, 540, 0.9, c) for m, n, c in (('EURUSD', 'EUR/USD', 0.0001), ('GBPUSD', 'GBP/USD', 0.0001), ('AUDUSD', 'AUD/USD', 0.00012), ('USDCAD', 'USD/CAD', 0.00012), ('USDCHF', 'USD/CHF', 0.00012), ('EURGBP', 'EUR/GBP', 0.00012), ('NZDUSD', 'NZD/USD', 0.00015), ('GBPJPY', 'GBP/JPY', 0.00015))}  # nur Runde 2
COSTS = {m: v[5] for m, v in MARKETS.items()}; NIGHT = 0.0001; DAY = dt.timedelta(1)

def read(folder, first=0, last=9999): return np.vstack([np.load(p) for p in sorted(glob.glob(f'{folder}/*.npy')) if first <= int(os.path.basename(p)[:4]) <= last])
def grid(x, tz, start, M, full=0.7):
    """Tage × M Minuten × (Eröffnung, Hoch, Tief, Schluss) ab Minute start der Ortszeit. Fehlende Minuten übernehmen den letzten Kurs, Tage mit weniger als dem Anteil full fallen weg."""
    Z = ZoneInfo(tz); t = x[:, 0]; d = dt.datetime.fromtimestamp(t[0], Z).date(); end = dt.datetime.fromtimestamp(t[-1], Z).date(); out, when, short = [], [], 0
    while d <= end:
        if d.weekday() < 5:
            a = int(dt.datetime(d.year, d.month, d.day, start // 60, start % 60, tzinfo=Z).timestamp()); i, k = np.searchsorted(t, [a, a + M * 60])
            if k - i >= full * M:
                at = ((t[i:k] - a) // 60).astype(int); src = np.searchsorted(at, np.arange(M), 'right') - 1; day = x[i:k][np.maximum(src, 0), 1:].copy(); have = np.zeros(M, bool); have[at] = True
                day[(~have) & (src >= 0)] = day[(~have) & (src >= 0)][:, 3:4]; day[src < 0] = x[i, 1]; out.append(day); when.append(d)
            elif k > i: short += 1
        d += dt.timedelta(1)
    return dict(x=np.array(out), when=when, short=short)
def prepare(x):
    """Je Tag Vortagesschluss, ATR(20, Wilder) bis zum Vortag, übliche Bewegung seit Eröffnung je Minute über die 14 Tage davor"""
    n, M = x.shape[:2]; close = x[:, -1, 3]; prev = np.concatenate([[np.nan], close[:-1]]); tr = np.maximum(x[:, :, 1].max(1), prev) - np.minimum(x[:, :, 2].min(1), prev); atr = np.full(n, np.nan)
    if n > 20:
        a = tr[1:21].mean()
        for i in range(21, n): atr[i] = a; a += (tr[i] - a) / 20
    move = np.abs(x[:, :, 3] / x[:, :1, 0] - 1); usual = np.full((n, M), np.nan)
    for i in range(14, n): usual[i] = move[i - 14:i].mean(0)
    return dict(prev=prev, atr=atr, usual=usual, last=a if n > 20 else np.nan)
def clock(x):
    """Devisen: Eine Handelswoche läuft von Sonntag bis Freitag 17 Uhr New York. Weichen Anfang und Ende einer Woche um dieselbe volle Stunde ab, geht die Uhr der Quelle falsch und die Woche wird verschoben.
    In den Wochen, in denen die USA und Europa die Uhr verschieden gestellt haben, reicht eines der beiden Enden (dort entsteht der Fehler, und am Rand fehlen manchmal Stunden).
    Schaut nur auf Uhrzeiten, nie auf Kurse. Gibt Kurse, Zahl verschobener Wochen und Wochen mit uneinheitlichem Bild (unverändert)."""
    Z = ZoneInfo('America/New_York'); t = x[:, 0]; cut = np.flatnonzero(np.diff(t) > 30 * 3600) + 1; x = x.copy(); moved = odd = 0
    def off(s, days):
        best = None
        for k in (-1, 0, 1):
            d = dt.datetime.fromtimestamp(s, Z).date() + k * DAY
            if d.weekday() == days: q = s - dt.datetime(d.year, d.month, d.day, 17, tzinfo=Z).timestamp(); best = q if best is None or abs(q) < abs(best) else best
        return best
    for i, k in zip(cut[:-1], cut[1:]):
        a, b = off(t[i], 6), off(t[k - 1] + 60, 4)
        if a is None or b is None: continue
        h, j = round(a / 3600), round(b / 3600)
        mid = t[k - 1] - 2 * 86400; gap = dt.datetime.fromtimestamp(mid, ZoneInfo('Europe/Berlin')).utcoffset() - dt.datetime.fromtimestamp(mid, Z).utcoffset() != dt.timedelta(hours=6)
        early = [abs(q + 3600) <= 900 for q in (a, b)]
        if h == j and abs(j) == 1 and abs(b - 3600 * j) <= 900 and abs(a - 3600 * h) <= 900: x[i:k, 0] -= 3600 * j; moved += 1
        elif gap and any(early): x[i:k, 0] += 3600; moved += 1
        elif h or j: odd += 1
    return x, moved, odd
# Dreiecke für fehlende Minuten: Paar mit Yen, zweites Paar, 1 = mal, −1 = geteilt; in dieser Reihenfolge
CROSS = dict(USDJPY=(('EURJPY', 'EURUSD', -1), ('GBPJPY', 'GBPUSD', -1), ('AUDJPY', 'AUDUSD', -1), ('CHFJPY', 'USDCHF', 1), ('CADJPY', 'USDCAD', 1)), EURJPY=(('USDJPY', 'EURUSD', 1), ('GBPJPY', 'EURGBP', 1), ('AUDJPY', 'EURAUD', 1), ('CHFJPY', 'EURCHF', 1), ('CADJPY', 'EURCAD', 1)))
def fill(x, crosses, a, b):
    """Ergänzt fehlende Minuten von a bis vor b aus zwei anderen Paaren, das erste vollständige Dreieck zählt. Hoch und Tief nur aus Eröffnung und Schluss. Gibt Kurse und Zahl der Minuten."""
    n = 0
    for p, q, sign in crosses:
        t = np.setdiff1d(np.intersect1d(p[:, 0], q[:, 0]), x[:, 0]); t = t[(t >= a) & (t < b)]; u, v = p[np.searchsorted(p[:, 0], t)], q[np.searchsorted(q[:, 0], t)]; o, c = (u[:, k] * v[:, k] ** float(sign) for k in (1, 4)); n += len(t)
        x = np.vstack([x, np.column_stack([t, o, np.maximum(o, c), np.minimum(o, c), c])]); x = x[np.argsort(x[:, 0], kind='stable')]
    return x, n
def market(m, raw, patch=None):
    """patch: (Dreiecke, von, bis) für lückenhafte Monate, Uhr der Dreiecke schon geprüft"""
    moved = odd = 0
    if m in ('USDJPY', 'EURJPY', *FX): raw, moved, odd = clock(raw)
    if patch: raw, _ = fill(raw, *patch)
    name, tz, start, M, full, _ = {**MARKETS, **FX}[m]; g = grid(raw, tz, start, M, full); return dict(m=m, M=M, raw=raw, short=g['short'], moved=moved, odd=odd, when=g['when'], x=g['x'], **prepare(g['x']))
def at(D, tz, day, minute, tol=10):
    """Eröffnung der ersten Kerze ab dieser Ortszeit, höchstens tol Minuten später"""
    t = dt.datetime(day.year, day.month, day.day, minute // 60, minute % 60, tzinfo=ZoneInfo(tz)).timestamp(); i = np.searchsorted(D['raw'][:, 0], t); return float(D['raw'][i, 1]) if i < len(D['raw']) and D['raw'][i, 0] < t + tol * 60 else None
def payday(d):
    """5., 10., 15., 20., 25., 30.; am Wochenende der Freitag davor"""
    due = lambda q: q.day % 5 == 0 and q.day <= 30
    return d.weekday() < 5 and (due(d) or d.weekday() == 4 and (due(d + DAY) or due(d + 2 * DAY)))
def trade(D, i, side, entry, price, nights=0): return dict(m=D['m'], day=D['when'][i], side=side, entry=float(entry), price=float(price), atr=float(D['atr'][i]), nights=nights)
def weak(D):
    own, rest, e = [], [], D['M'] - 5
    for i in range(21, len(D['x']) - 1):
        if D['when'][i + 1] - D['when'][i] != DAY: continue
        q = D['x'][i]; hi, lo = q[:e, 1].max(), q[:e, 2].min(); low = hi > lo and (q[e - 1, 3] - lo) / (hi - lo) < 0.2; (own if low else rest).append(trade(D, i, 1, q[e, 0], D['x'][i + 1, e, 0], 1))
    return own, rest
def night(D):
    e = D['M'] - 5; x, w = D['x'], D['when']; return [trade(D, i, 1, x[i, e, 0], x[i + 1, 5, 0], 1) for i in range(21, len(x) - 1) if w[i + 1] - w[i] == DAY], [trade(D, i, 1, x[i, 5, 0], x[i, e, 0]) for i in range(21, len(x))]
def paydays(D):
    """Braucht nur Kurse bei Ein- und Ausstieg. Montags um 3 Uhr Tokio ist der Markt noch zu, also kein Trade. Eine Nacht Finanzierung, donnerstags (Tokio) drei."""
    own, rest, w = [], [], D['when']; after = np.append(D['atr'][1:], D['last']); d, i = w[21], 20
    while d <= w[-1]:
        while i + 1 < len(w) and w[i + 1] < d: i += 1
        if d.weekday() < 5:
            a, b = at(D, 'Asia/Tokyo', d, 180), at(D, 'Asia/Tokyo', d, 595)
            if a and b: (own if payday(d) else rest).append(dict(m=D['m'], day=d, side=1, entry=a, price=b, atr=float(after[i]), nights=3 if d.weekday() == 3 else 1))
        d += DAY
    return own, rest
def gold(D):
    own, rest = [], []
    for i in range(21, len(D['x'])):
        d = D['when'][i]; m, a = at(D, 'Europe/London', d, 630), at(D, 'Europe/London', d, 900); b = at(D, 'Europe/London', d + DAY, 630) if d.weekday() < 4 else None
        if a and b: own.append(trade(D, i, 1, a, b, 1))
        if m and a: rest.append(trade(D, i, 1, m, a))
    return own, rest
def usual_range(D):
    out, M = [], D['M']
    for d in range(21, len(D['x'])):
        q, prev, first = D['x'][d], D['prev'][d], D['x'][d, 0, 0]; mean = np.cumsum(q[:, 1:].mean(1)) / np.arange(1, M + 1); pos = None
        for i in range(30, M, 30):
            c = q[i - 1, 3]; u = D['usual'][d, i - 1]; up, dn = max(first, prev) * (1 + u), min(first, prev) * (1 - u)
            if pos and (c < max(up, mean[i - 1]) if pos[0] > 0 else c > min(dn, mean[i - 1])): out.append(trade(D, d, *pos, q[i, 0])); pos = None
            if not pos and (c > up or c < dn): pos = (1 if c > up else -1, q[i, 0])
        if pos: out.append(trade(D, d, *pos, q[-1, 3]))
    return out, None
def direction(D):
    out = []
    for d in range(21, len(D['x'])):
        q, atr = D['x'][d], D['atr'][d]; m = q[149, 3] - q[0, 0]; side = 1 if m > atr / 2 else -1 if m < -atr / 2 else 0
        if not side: continue
        e = q[150, 0]; stop = e - side * atr / 2; hit = q[150:, 2] <= stop if side > 0 else q[150:, 1] >= stop; k = int(hit.argmax()); out.append(trade(D, d, side, e, (min if side > 0 else max)(q[150 + k, 0], stop) if hit.any() else q[-1, 3]))
    return out, None
# Jede Regel liefert ihre Trades und den Vergleich „nur halten“ (oder None)
RULES = {1: weak, 2: paydays, 3: night, 4: gold, 5: usual_range, 6: direction}; NAMES = {1: 'Schwacher Schluss', 2: 'Zahltage in Japan', 3: 'Nacht', 4: 'Gold-Nacht', 5: 'Üblicher Bereich', 6: 'Tagesrichtung'}
WHERE = {1: INDEX, 2: ('USDJPY', 'EURJPY'), 3: INDEX, 4: ('XAUUSD', 'XAGUSD'), 5: TREND, 6: TREND}
week = lambda d: (d.toordinal() - 1) // 7
def facts(trades, a, z, costs, factor=1):
    """Ergebnis je Trade in Tagesschwankungen (ATR des Marktes), damit alle Märkte gleich zählen; Wochensummen über alle Märkte. costs: Anteil je Seite und Markt"""
    t = [q for q in trades if a <= q['day'] < z]; w0, n = week(a), week(z - dt.timedelta(1)) - week(a) + 1
    if not t: return dict(n=0, r=np.zeros(0), s=np.zeros(n), years={})
    side, e, p, atr, c, nights = np.array([(q['side'], q['entry'], q['price'], q['atr'], costs[q['m']], q.get('nights', 0)) for q in t], float).T; r = (side * (p - e) - factor * c * (e + p) - NIGHT * nights * e) / atr; w = np.array([week(q['day']) - w0 for q in t]); s = np.bincount(w, r, n); y = np.array([q['day'].year for q in t]); m = np.array([q['m'] for q in t])
    sd = s.std(ddof=1); return dict(n=len(t), r=r, s=s, w=w, m=m, y=y, side=side, pct=float((side * (p / e - 1) - factor * c * (1 + p / e) - NIGHT * nights).mean() * 100), mean=float(r.mean()), hit=float((r > 0).mean()), t=float(s.mean() / sd * np.sqrt(n)) if sd else 0.0, sharpe=float(s.mean() / sd * np.sqrt(52.18)) if sd else 0.0, years={int(k): float(r[y == k].sum()) for k in np.unique(y)}, markets={str(k): float(r[m == k].mean()) for k in np.unique(m)}, rest=float(s.sum() - np.sort(s)[-5:].sum()))
def versus(own, rest, a, z, mix=False):
    """t-Wert des Unterschieds der Schnitte vor Kosten, Wochen als Block. mix: gewöhnliche Tage so gewichtet, dass die Wochentage gleich verteilt sind"""
    own, rest = ([q for q in t if a <= q['day'] < z] for t in (own, rest)); w0, n = week(a), week(z - DAY) - week(a) + 1; get = lambda t: (np.array([q['side'] * (q['price'] - q['entry']) / q['atr'] for q in t]), np.array([week(q['day']) - w0 for q in t]), np.array([q['day'].weekday() for q in t]))
    x, i, d = get(own); y, k, e = get(rest); g = np.ones(len(y))
    if mix: share = np.bincount(d, minlength=7) / len(d); have = np.bincount(e, minlength=7) / len(e); g = np.where(have > 0, share / np.where(have > 0, have, 1), 0)[e]
    mx, my = x.mean(), (g * y).sum() / g.sum(); dev = np.bincount(i, x - mx, n) / len(x) - np.bincount(k, g * (y - my), n) / g.sum(); return float((mx - my) / np.sqrt((dev ** 2).sum()))
def reality(S, runs=10000, seed=3):
    """Varianten × Wochen. p-Wert je Variante, korrigiert für alle Varianten (größter t-Wert unter Zufall, ganze Wochen gemeinsam gezogen)"""
    N = S.shape[1]; mean = S.mean(1); sd = S.std(1, ddof=1); sd = np.where(sd > 0, sd, np.inf); t = mean / sd * np.sqrt(N); r = np.random.default_rng(seed); top = np.empty(runs); C = S - mean[:, None]
    for k in range(0, runs, 500):
        q = min(500, runs - k); W = np.stack([np.bincount(r.integers(0, N, N), minlength=N) for _ in range(q)]).astype(float); b = C @ W.T / N; v = np.sqrt(np.maximum((C ** 2) @ W.T / N - b ** 2, 1e-30) * N / (N - 1)); v = np.where(np.isfinite(sd)[:, None], v, np.inf); top[k:k + q] = (b / v * np.sqrt(N)).max(0)
    return np.array([(np.sum(top >= x) + 1) / (runs + 1) for x in t]), t
