# Kern der freien Daytrading-Suche: Daten, Auswahl der Coins, Signale, Trades, Auswertung. Regeln am Ende von SPEC.md, nicht ändern. Nicht Teil der App.
import glob, os
import numpy as np
HOUR, DAY = 3600, 24
MAJOR = {'BTCUSDT', 'ETHUSDT'}
NOT = {'USDCUSDT', 'BUSDUSDT', 'TUSDUSDT', 'FDUSDUSDT', 'USD1USDT', 'USDEUSDT', 'EURUSDT', 'BTCDOMUSDT', 'DEFIUSDT', 'FOOTBALLUSDT', 'BLUEBIRDUSDT', 'BTCSTUSDT'}

def load(folder, before=None):
    """Felder Stunde × Coin. Fehlende Stunden sind NaN. O H L C Kurse, Q Umsatz, B aggressive Käufe, F Funding genau zu Beginn der Stunde."""
    raw = {}
    for p in sorted(glob.glob(f'{folder}/*.npz')):
        coin = os.path.basename(p).split('.')[0]
        if coin not in NOT: z = np.load(p); raw.setdefault(coin, []).append((z['k'], z['f']))
    raw = {c: (np.vstack([x[0] for x in v]), np.vstack([x[1] for x in v])) for c, v in raw.items()}
    lo = min(k[:, 0].min() for k, _ in raw.values()) // 3.6e6; hi = max(k[:, 0].max() for k, _ in raw.values()) // 3.6e6
    if before: hi = min(hi, before // HOUR - 1)
    lo = int(lo // 24 * 24); T = int(hi) - lo + 1; coins = sorted(raw); d = {k: np.full((T, len(coins)), np.nan) for k in 'OHLCQB'}; F = np.zeros((T, len(coins)))
    for j, c in enumerate(coins):
        k, f = raw[c]; i = (k[:, 0] // 3.6e6).astype(int) - lo; ok = (i < T) & (k[:, 3] > 0) & (k[:, 5] > 0)  # Stunden ohne Umsatz: nicht handelbar
        for n, key in enumerate('OHLCQB'): d[key][i[ok], j] = k[ok, n + 1]
        if len(f): i = np.round(f[:, 0] / 3.6e6).astype(int) - lo; ok = (i >= 0) & (i < T); np.add.at(F, (i[ok], j), f[ok, 1])
    return dict(d, F=F, t0=lo * HOUR, coins=coins)

def rolling(x, n, least=None):
    """Summe und Anzahl der letzten n Werte einschließlich des aktuellen, NaN übersprungen"""
    ok = np.isfinite(x); s = np.cumsum(np.where(ok, x, 0), 0); m = np.cumsum(ok, 0)
    lag = lambda a: np.vstack([np.zeros((min(n, len(a)), a.shape[1]), a.dtype), a[:-n]]) if len(a) > n else np.zeros_like(a)
    s, m = s - lag(s), m - lag(m)
    return np.where(m >= (least or n), s, np.nan), m
def mean(x, n, least=None): s, m = rolling(x, n, least); return s / np.maximum(m, 1)
def std(x, n, least=None): a = mean(x, n, least); return np.sqrt(np.maximum(mean(x * x, n, least) - a * a, 0))
def extreme(x, n, f):
    """Hoch (np.fmax) oder Tief (np.fmin) der letzten n Stunden einschließlich der aktuellen"""
    out, have, step = x.copy(), 1, None
    while have < n:
        k = min(have, n - have); y = out.copy(); y[k:] = f(out[k:], out[:-k]); y[:k] = out[:k]; out = y; have += k
    out[:n - 1] = np.nan; return out
def before(x, k=1): y = np.full_like(x, np.nan); y[k:] = x[:-k]; return y

def universe(d, top=40):
    """Je UTC-Tag die Coins mit dem höchsten Umsatz der 30 Tage davor, mindestens 30 Tage gelistet"""
    T, C = d['Q'].shape; days = T // 24; q = np.nansum(d['Q'][:days * 24].reshape(days, 24, C), 1); live = np.isfinite(d['C'][:days * 24]).reshape(days, 24, C).any(1); out = np.zeros((T, C), bool)
    for i in range(30, (T + 23) // 24):
        ok = live[i - 30:i].all(0); s = np.where(ok, q[i - 30:i].sum(0), -1); best = [j for j in np.argsort(-s, kind='stable')[:top] if s[j] > 0]
        out[i * 24:(i + 1) * 24, best] = True
    return out
def places(d, top=40):
    """Platz nach Umsatz der 30 Tage davor je UTC-Tag und Coin (−1: nicht in der Auswahl), dazu der Coin je Platz"""
    U = universe(d, top)[::24]; days = len(d['Q']) // 24; q = np.nansum(d['Q'][:days * 24].reshape(days, 24, -1), 1); rank = np.full(U.shape, -1); coin = np.full((len(U), top), -1)
    for i in range(30, len(U)): j = np.flatnonzero(U[i]); j = j[np.argsort(-q[i - 30:i, j].sum(0), kind='stable')]; rank[i, j] = np.arange(len(j)); coin[i, :len(j)] = j
    return rank, coin
def daily_sd(d): r = np.log(d['C'] / before(d['C'])); return std(r, 720, 480) * np.sqrt(24)

def play(d, sd, t, c, side, hold, cost=1.0, single=True):
    """t: Stunde der Signalkerze. Einstieg zur Eröffnung von t+1, Schluss am Ende von t+hold, Stop eine Tagesschwankung sd[t]."""
    T = len(d['C']); order = np.lexsort((t, c)); t, c, side = t[order], c[order], side[order].astype(float)
    ok = t + 1 < T; ok[ok] &= np.isfinite(d['O'][t[ok] + 1, c[ok]]) & (sd[t[ok], c[ok]] >= 0.01); t, c, side = t[ok], c[ok], side[ok]
    n = len(t); entry = d['O'][np.minimum(t + 1, T - 1), c]; risk = sd[t, c]; stop = entry * (1 - side * risk); price = np.full(n, np.nan); until = np.zeros(n, int); done = np.zeros(n, bool); last = entry.copy()
    for k in range(1, hold + 1):
        i = np.minimum(t + k, T - 1); inside = t + k < T; o, h, l, x = (d[f][i, c] for f in 'OHLC'); o = np.where(k == 1, entry, o); live = inside & ~done & np.isfinite(x)
        hit = live & np.where(side > 0, l <= stop, h >= stop)
        price[hit] = np.where(side > 0, np.minimum(o, stop), np.maximum(o, stop))[hit]; until[hit] = t[hit] + k + 1; done |= hit; last = np.where(live & ~hit, x, last)
    stopped = done.copy(); price = np.where(done, price, last); until = np.where(done, until, np.minimum(t + hold + 1, T))
    if single:  # ein Trade gleichzeitig je Coin
        keep = np.zeros(n, bool); free, coin = 0, -1
        for i in range(n):
            if c[i] != coin: coin, free = c[i], 0
            if t[i] + 1 >= free: keep[i] = True; free = until[i]
    else: keep = np.ones(n, bool)
    cum = np.vstack([np.cumsum(d['F'], 0), np.zeros((1, d['F'].shape[1]))]); cum[-1] = cum[-2]
    fund = cum[until, c] - cum[t + 1, c]; fee = np.array([0.0007 if x in MAJOR else 0.001 for x in d['coins']])[c] * cost
    gross = side * (price / entry - 1); net = gross - fee * (1 + price / entry) - side * fund
    return {k: v[keep] for k, v in dict(c=c, at=t + 1, until=until, side=side, gross=gross / risk, net=net / risk, pct=net, risk=risk, stopped=stopped).items()}

def signals(d, top=40):
    """Alle Varianten. S: +1 Long, −1 Short, 0 nichts, je Stunde und Coin, bekannt am Ende der Stunde."""
    O, H, L, C, Q, B, F = (d[k] for k in 'OHLCQBF'); T, N = C.shape; hour = np.arange(T) % 24; U = universe(d, top); sd = daily_sd(d); sh = sd / np.sqrt(24); btc = d['coins'].index('BTCUSDT')
    U = U & np.isfinite(sd); out = []
    def add(fam, name, hold, mask, side): out.append(dict(fam=fam, name=f'{name} {"L" if side > 0 else "S"} {hold}h', hold=hold, S=np.where(mask & U, side, 0).astype(np.int8)))
    ret = lambda n: C / before(C, n) - 1
    r1, r4, r24, r168 = ret(1), ret(4), ret(24), ret(168); loud = Q > 3 * mean(Q, 168, 100); bull = (C[:, btc] > mean(C, 480, 400)[:, btc])[:, None]; bear = (C[:, btc] < mean(C, 480, 400)[:, btc])[:, None]
    with np.errstate(invalid='ignore'):
        for days in (1, 3, 10, 20):  # Ausbruch
            hi, lo = before(extreme(H, days * 24, np.fmax)), before(extreme(L, days * 24, np.fmin)); up, dn = C > hi, C < lo
            for fname, fu, fd in (('', True, True), (' Umsatz', loud, loud), (' BTC', bull, bear)):
                for hold in (4, 12, 24): add('Ausbruch', f'Ausbruch {days}T{fname}', hold, up & fu, 1); add('Ausbruch', f'Ausbruch {days}T{fname}', hold, dn & fd, -1)
        for h, r in ((1, r1), (4, r4)):  # heftige Bewegung
            for k in (3, 5):
                lim = k * before(sh, h) * np.sqrt(h); up, dn = r > lim, r < -lim
                for hold in (4, 12, 24):
                    add('Umkehr', f'Umkehr {h}h>{k}s', hold, dn, 1); add('Umkehr', f'Umkehr {h}h>{k}s', hold, up, -1); add('Mitgehen', f'Mitgehen {h}h>{k}s', hold, up, 1); add('Mitgehen', f'Mitgehen {h}h>{k}s', hold, dn, -1)
        trend = C > mean(C, 480, 400); fall = C < mean(C, 480, 400)
        for b in range(0, 24, 4):  # Tageszeit: Einstieg zu Beginn des Blocks, UTC
            now = (hour == (b - 1) % 24)[:, None]
            for fname, fu, fd in (('', True, True), (' Trend', trend, fall)): add('Tageszeit', f'Block {b:02d}{fname}', 4, now & fu, 1); add('Tageszeit', f'Block {b:02d}{fname}', 4, now & fd, -1)
        fund = rolling(F, 24)[0]; taker = rolling(B, 24, 20)[0] / rolling(Q, 24, 20)[0]; shock = rolling(Q, 24, 20)[0] / rolling(Q, 720, 480)[0]; end = (hour == 23)[:, None]
        for name, x in (('Rendite 1T', r24), ('Rendite 7T', r168), ('Funding', fund), ('Käufer', taker), ('Umsatzsprung', shock)):  # täglicher Vergleich, je 5 Coins, 0 bis 24 Uhr UTC
            y = np.where(U & end & np.isfinite(x), x, np.nan); rank = np.full(y.shape, np.nan); num = np.isfinite(y).sum(1)
            for i in np.flatnonzero(num >= 10 if top >= 10 else num >= 1): j = np.flatnonzero(np.isfinite(y[i])); rank[i, j[np.argsort(y[i, j], kind='stable')]] = np.arange(len(j))
            k = 5 if top >= 10 else 1; high, low = rank >= num[:, None] - k, rank < k
            for n, m in ((f'{name} hoch', high), (f'{name} tief', low)): add('Vergleich', n, 24, m, 1); add('Vergleich', n, 24, m, -1)
            for n, s in ((f'{name} hoch gegen tief', 1), (f'{name} tief gegen hoch', -1)): out.append(dict(fam='Vergleich', name=f'{n} L+S 24h', hold=24, S=(np.where(high, s, 0) - np.where(low, s, 0)).astype(np.int8)))
        z = r1 / before(sh); lead = z[:, [btc]]; alt = np.ones(N, bool); alt[btc] = False  # Nachlaufen hinter Bitcoin
        for k in (2, 3):
            for hold in (1, 4): add('Nachlaufen', f'Nachlaufen >{k}s', hold, (lead > k) & (z < lead / 2) & alt, 1); add('Nachlaufen', f'Nachlaufen >{k}s', hold, (lead < -k) & (z > lead / 2) & alt, -1)
        hi, lo = extreme(H, 24, np.fmax), extreme(L, 24, np.fmin); day = hour == 23; rng = (hi - lo) / C; calm = np.zeros((T, N), bool); top_, low_ = np.full((T, N), np.nan), np.full((T, N), np.nan)  # Ausbruch nach dem ruhigsten Tag seit einer Woche
        ends = np.flatnonzero(day)
        for i in ends:
            if i < 24 * 7 + 23: continue
            q = rng[i] <= np.min(rng[i - 144:i + 1:24], 0); s = slice(i + 1, i + 25); calm[s], top_[s], low_[s] = q, hi[i], lo[i]
        first = before(C)
        for hold in (12, 24): add('Ruhe', 'Ruhiger Tag', hold, calm & (C > top_) & ~(first > top_), 1); add('Ruhe', 'Ruhiger Tag', hold, calm & (C < low_) & ~(first < low_), -1)
        paid = np.where(F != 0, F, np.nan)  # Funding zu Beginn dieser Stunde bezahlt
        for lim in (0.0005, 0.001):
            for hold in (8, 24):
                add('Funding', f'Funding >{lim:.2%} dagegen', hold, paid > lim, -1); add('Funding', f'Funding >{lim:.2%} dagegen', hold, paid < -lim, 1); add('Funding', f'Funding >{lim:.2%} mit', hold, paid > lim, 1); add('Funding', f'Funding >{lim:.2%} mit', hold, paid < -lim, -1)
        move = C / before(C, 16) - 1; at = (hour == 15)[:, None]
        for k in (0.5, 1.0): add('Tagesrichtung', f'Tagesrichtung >{k}s', 8, at & (move > k * sd), 1); add('Tagesrichtung', f'Tagesrichtung >{k}s', 8, at & (move < -k * sd), -1)
    return out

def reality(w, runs=4000, seed=1):
    """w: Wochensummen × Varianten. p-Wert je Variante, korrigiert für alle Versuche (größter t-Wert unter der Annahme: keine hat einen Vorteil)."""
    n = len(w); tv = lambda x: x.mean(0) / np.maximum(x.std(0, ddof=1), 1e-12) * np.sqrt(n); t = tv(w); z = w - w.mean(0); r = np.random.default_rng(seed); top = np.empty(runs)
    for i in range(runs): top[i] = tv(z[r.integers(0, n, n)]).max()
    return (1 + (top[:, None] >= t).sum(0)) / (runs + 1)
def area(week, net, weeks, tail=0.005, runs=10000, seed=2):
    """Bereich des Schnitts je Trade, ganze Wochen gezogen"""
    s = np.bincount(week, net, weeks); m = np.bincount(week, minlength=weeks); i = np.random.default_rng(seed).integers(0, weeks, (runs, weeks)); a, b = s[i].sum(1), m[i].sum(1); x = np.sort(a[b > 0] / b[b > 0])
    return x[int(len(x) * tail)], x[int(np.ceil(len(x) * (1 - tail))) - 1]
