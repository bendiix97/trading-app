# Rechenkern der Suche über viele Märkte: Kurse in Börsenzeit, Kennzahlen über alle Märkte zusammen. Regeln am Ende von SPEC.md. Nicht Teil der App.
import datetime as dt, glob, os
from zoneinfo import ZoneInfo
import numpy as np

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
    return dict(prev=prev, atr=atr, usual=usual)
week = lambda d: (d.toordinal() - 1) // 7
def facts(trades, a, z, costs, factor=1):
    """Ergebnis je Trade in Tagesschwankungen (ATR des Marktes), damit alle Märkte gleich zählen; Wochensummen über alle Märkte. costs: Anteil je Seite und Markt"""
    t = [q for q in trades if a <= q['day'] < z]; w0, n = week(a), week(z - dt.timedelta(1)) - week(a) + 1
    if not t: return dict(n=0, r=np.zeros(0), s=np.zeros(n), years={})
    side, e, p, atr, c = np.array([(q['side'], q['entry'], q['price'], q['atr'], costs[q['m']]) for q in t], float).T; r = (side * (p - e) - factor * c * (e + p)) / atr; w = np.array([week(q['day']) - w0 for q in t]); s = np.bincount(w, r, n); y = np.array([q['day'].year for q in t]); m = np.array([q['m'] for q in t])
    sd = s.std(ddof=1); return dict(n=len(t), r=r, s=s, w=w, m=m, y=y, side=side, pct=float((side * (p / e - 1) - factor * c * (1 + p / e)).mean() * 100), mean=float(r.mean()), hit=float((r > 0).mean()), t=float(s.mean() / sd * np.sqrt(n)) if sd else 0.0, sharpe=float(s.mean() / sd * np.sqrt(52.18)) if sd else 0.0, years={int(k): float(r[y == k].sum()) for k in np.unique(y)}, markets={str(k): float(r[m == k].mean()) for k in np.unique(m)}, rest=float(s.sum() - np.sort(s)[-5:].sum()))
def reality(S, runs=10000, seed=3):
    """Varianten × Wochen. p-Wert je Variante, korrigiert für alle Varianten (größter t-Wert unter Zufall, ganze Wochen gemeinsam gezogen)"""
    N = S.shape[1]; mean = S.mean(1); sd = S.std(1, ddof=1); sd = np.where(sd > 0, sd, np.inf); t = mean / sd * np.sqrt(N); r = np.random.default_rng(seed); top = np.empty(runs); C = S - mean[:, None]
    for k in range(0, runs, 500):
        q = min(500, runs - k); W = np.stack([np.bincount(r.integers(0, N, N), minlength=N) for _ in range(q)]).astype(float); b = C @ W.T / N; v = np.sqrt(np.maximum((C ** 2) @ W.T / N - b ** 2, 1e-30) * N / (N - 1)); v = np.where(np.isfinite(sd)[:, None], v, np.inf); top[k:k + q] = (b / v * np.sqrt(N)).max(0)
    return np.array([(np.sum(top >= x) + 1) / (runs + 1) for x in t]), t
