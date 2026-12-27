# Rechnet die Suche des Nasdaq-Tests getrennt nach, ohne Code aus nq-test.py, nur mit einfachen Schleifen. Regeln am Ende von SPEC.md.
# python3 scripts/nq-gegenprobe.py <Ordner> <letztes Jahr>   Gibt je Regel Anzahl und Summe in Prozent nach 0,02 % je Seite ab 2011 aus.
import datetime as dt, sys
from zoneinfo import ZoneInfo
import numpy as np
NY = ZoneInfo('America/New_York'); days = {}
for y in range(2010, int(sys.argv[2]) + 1):
    for t, o, h, l, c in np.load(f'{sys.argv[1]}/{y}.npy').tolist():
        w = dt.datetime.fromtimestamp(t, NY); m = w.hour * 60 + w.minute - 570
        if 0 <= m < 390 and w.weekday() < 5 and not (w.year == 2019 and w.month == 3): days.setdefault(w.date(), {})[m] = (o, h, l, c)
D = []
for d in sorted(days):
    q = days[d]
    if len(q) < 370: continue
    last = q[min(q)][0]; full = []
    for m in range(390):
        b = q.get(m) or (last,) * 4; full.append(b); last = b[3]
    D.append((d, full))
def out(b, i, s, stop, target):  # läuft Minute für Minute
    for o, h, l, c in b[i:]:
        if s * ((l if s > 0 else h) - stop) <= 0: return stop if s * (o - stop) > 0 else o
        if target and s * ((h if s > 0 else l) - target) >= 0: return target
    return b[-1][3]
T = {k: [] for k in range(1, 7)}; tr = []; atr = None
for n, (d, b) in enumerate(D):
    hi, lo, O = max(x[1] for x in b), min(x[2] for x in b), b[0][0]; P = D[n - 1][1][-1][3] if n else None
    if n >= 21:
        def note(k, s, i, price): e = b[i][0]; T[k].append((d, s, i, s * (price - e) / e * 100 - 0.02 * (1 + price / e)))
        s = (b[4][3] > O) - (b[4][3] < O); e = b[5][0]
        if s:
            stop = min(x[2] for x in b[:5]) if s > 0 else max(x[1] for x in b[:5])
            if s * (e - stop) > 0: note(1, s, 5, out(b, 5, s, stop, e + 10 * (e - stop)))
        have = 0; at = None
        for i in range(30, 391, 30):
            if i == 390:
                if have: note(2, have, at, b[-1][3])
                break
            c = b[i - 1][3]; usual = sum(abs(D[n - k][1][i - 1][3] / D[n - k][1][0][0] - 1) for k in range(1, 15)) / 14; up, dn = max(O, P) * (1 + usual), min(O, P) * (1 - usual); avg = sum((x[1] + x[2] + x[3]) / 3 for x in b[:i]) / i
            if have > 0 and (c < up or c < avg) or have < 0 and (c > dn or c > avg): note(2, have, at, b[i][0]); have = 0
            if not have and (c > up or c < dn): have, at = (1 if c > up else -1), i
        s = (b[29][3] > P) - (b[29][3] < P)
        if s: note(3, s, 360, b[-1][3])
        H, L = max(x[1] for x in b[:60]), min(x[2] for x in b[:60])
        for i in range(75, 331, 15):
            c = b[i - 1][3]
            if c > H or c < L: s = 1 if c > H else -1; note(4, s, i, out(b, i, s, L if s > 0 else H, None)); break
        g = b[149][3] - O
        if abs(g) > atr / 2: s = 1 if g > 0 else -1; note(5, s, 150, out(b, 150, s, b[150][0] - s * atr / 2, None))
        g = O - P; s = -1 if g > 0 else 1
        if abs(g) > atr / 2 and s * (P - e) > 0: note(6, s, 5, out(b, 5, s, e - s * atr / 2, P))
    if n:
        r = max(hi, P) - min(lo, P); tr.append(r)
        if len(tr) == 20: atr = sum(tr) / 20
        elif len(tr) > 20: atr = (atr * 19 + r) / 20
for k, v in T.items(): v = [x for x in v if x[0].year >= 2011]; print(k, len(v), round(sum(x[3] for x in v), 4))
