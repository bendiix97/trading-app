# Suche über viele Märkte, Runde 2: breit über 2.180 Versuche, Einstiege 2011 bis 2019. Festgelegt am Ende von SPEC.md, nicht ändern. Nicht Teil der App.
# python3 scripts/breit_runde2.py <Ordner 2010–2019> <Ergebnis Runde 1> [Ergebnisdatei]
import datetime as dt, json, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import breit_kern as K
A, Z = dt.date(2011, 1, 1), dt.date(2020, 1, 1); ALL = {**K.MARKETS, **K.FX}; COSTS = {m: v[5] for m, v in ALL.items()}
GROUPS = dict(Alle=tuple(ALL), Indizes=K.INDEX, Rohstoffe=('XAUUSD', 'XAGUSD', 'WTIUSD'), Devisen=('USDJPY', 'EURJPY', *K.FX)); PART = {'1/4': 0.25, '1/2': 0.5, '3/4': 0.75}
spot = lambda M, q: int(M * q) // 5 * 5
def signals(D):
    """(Name, Tag, Minute, Richtung mit der Bewegung). Alles nur aus Kursen vor der Einstiegsminute."""
    x, prev, atr, M = D['x'], D['prev'], D['atr'], D['M']; n = len(x); days = np.arange(n) >= 21; first = x[:, 0, 0]; H, L, close = x[:, :, 1].max(1), x[:, :, 2].min(1), x[:, -1, 3]; out = []
    def add(name, move, limit, i, ok=True): d = np.flatnonzero(days & ok & (np.abs(move) > limit)); out.append((name, d, np.full(len(d), i), np.sign(move[d]).astype(int)))
    with np.errstate(invalid='ignore'):
        for name, q in PART.items():
            for ref, r in (('Eröffnung', first), ('Vortag', prev)):
                for k in (0.25, 0.5, 0.75, 1.0): add(f'A {name} {ref} {k:g}', x[:, spot(M, q) - 1, 3] - r, k * atr, spot(M, q))
        steps = np.arange(30, M - 29, 30); c = x[:, steps - 1, 3]; one = None
        for m in (1, 5, 10, 20, 55):
            hi, lo = np.full(n, np.nan), np.full(n, np.nan)
            for t in range(m, n): hi[t], lo[t] = H[t - m:t].max(), L[t - m:t].min()
            s = (c > hi[:, None]).astype(int) - (c < lo[:, None]); d = np.flatnonzero(days & s.any(1)); j = (s[d] != 0).argmax(1); out.append((f'B {m}T', d, steps[j], s[d, j])); one = one or out[-1][1:]
        g = H - L; calm = dict(innen=[t >= 2 and H[t - 1] < H[t - 2] and L[t - 1] > L[t - 2] for t in range(n)], eng4=[t >= 4 and g[t - 1] == g[t - 4:t].min() for t in range(n)], eng7=[t >= 7 and g[t - 1] == g[t - 7:t].min() for t in range(n)])
        for name, ok in calm.items(): w = np.array(ok)[one[0]]; out.append((f'C {name}', *(q[w] for q in one)))
        e = M - 5; hi, lo, now = x[:, :e, 1].max(1), x[:, :e, 2].min(1), x[:, e - 1, 3]; place = np.where(hi > lo, (now - lo) / np.where(hi > lo, hi - lo, 1), 0.5) - 0.5
        for q in (0.1, 0.2): add(f'D Lage {q}', place, 0.5 - q, e)
        for k in (0.5, 1.0): add(f'D Tag {k:g}', now - prev, k * atr, e)
        for k in (0.25, 0.5, 1.0):
            for i in (5, 30): add(f'E {k:g} {i}min', first - prev, k * atr, i)
        rel = atr / prev; med = np.array([np.nanmedian(rel[max(t - 250, 0):t]) if t >= 121 else np.nan for t in range(n)])
        for name, q in PART.items():
            for k in (0.5, 1.0):
                for label, ok in (('unruhig', rel > med), ('ruhig', rel <= med)): add(f'F {name} {k:g} {label}', x[:, spot(M, q) - 1, 3] - first, k * atr, spot(M, q), ok)
    return out
def outcome(D, d, i, side, leave, stop):
    """Ausstiegskurs, Nächte, gültig. leave: C Schluss, N fünf Minuten nach der nächsten Eröffnung, D nächster Tag zur Einstiegszeit. Berührt eine Minute den Stop, zählt der Stop, bei einem Sprung die Eröffnung."""
    x, M, n = D['x'], D['M'], len(D['x']); follow = np.array([k + 1 < n and D['when'][k + 1] - D['when'][k] == K.DAY for k in range(n)]); ok = np.ones(len(d), bool) if leave == 'C' else follow[d]; price, nights = np.full(len(d), np.nan), np.zeros(len(d), int); s = x[d, i, 0] - side * D['atr'][d] / 2
    for m in np.unique(i):
        w = np.flatnonzero((i == m) & ok); a, sd = d[w], side[w]; end = {'C': 0, 'N': 5, 'D': m}[leave]; path = x[a, m:] if leave == 'C' else np.concatenate([x[a, m:], x[a + 1, :end]], 1); price[w] = x[a, -1, 3] if leave == 'C' else x[a + 1, end, 0]; nights[w] = leave != 'C'
        if stop and len(w):
            lim = s[w][:, None]; hit = np.where(sd[:, None] > 0, path[:, :, 2] <= lim, path[:, :, 1] >= lim); got = hit.any(1); j = hit.argmax(1); o = path[np.arange(len(w)), j, 0]; f = np.where(sd > 0, np.minimum(o, s[w]), np.maximum(o, s[w])); price[w[got]] = f[got]; nights[w[got]] = (j[got] >= M - m).astype(int)
    return price, nights, ok
def variants(D): return [(f'{name} | {"mit" if sign > 0 else "gegen"} | {leave}{" Stop" if stop else ""}', d, i, side * sign, leave, stop) for name, d, i, side in signals(D) for sign in (1, -1) for leave in ('ND' if name[0] == 'D' else 'CND') for stop in ((False,) if name[0] in 'DF' else (False, True))]
def book(D, m, d, i, side, leave, stop):
    p, nights, ok = outcome(D, d, i, side, leave, stop); d, i, side, p, nights = d[ok], i[ok], side[ok], p[ok], nights[ok]; e, atr = D['x'][d, i, 0], D['atr'][d]; g = side * (p - e) / atr; c = COSTS[m] * (e + p) / atr; return dict(d=d, gross=g, net=g - c - K.NIGHT * nights * e / atr, double=g - 2 * c - K.NIGHT * nights * e / atr, pct=(g - c - K.NIGHT * nights * e / atr) * atr / e * 100)
def play(D, m): return [(v[0], book(D, m, *v[1:])) for v in variants(D)]
W0 = K.week(A); WEEKS = K.week(Z - K.DAY) - W0 + 1; YEARS = np.arange(2011, 2020)
def condense(D, r):
    """Was für die Zusammenfassung über Märkte nötig ist"""
    day = [D['when'][k] for k in r['d']]; w = np.array([A <= q < Z for q in day], bool); day = [q for q, k in zip(day, w) if k]; r = {k: v[w] for k, v in r.items()}; y = np.array([q.year for q in day], int); return dict(n=len(day), s=np.bincount(np.array([K.week(q) - W0 for q in day], int), r['net'], WEEKS), years=np.array([r['net'][y == k].sum() for k in YEARS]), count=np.array([(y == k).sum() for k in YEARS]), gross=r['gross'].sum(), double=r['double'].sum(), pct=r['pct'].sum(), wins=(r['net'] > 0).sum())
def features(D, m):
    """Merkmale zu drei Uhrzeiten je Tag, nur Vergangenheit, in ATR"""
    x, prev, atr, M, n = D['x'], D['prev'], D['atr'], D['M'], len(D['x']); close = np.append(prev[1:], x[-1, -1, 3]); H, L = x[:, :, 1].max(1), x[:, :, 2].min(1); rows, at = [], []
    for z, q in enumerate(PART.values()):
        i = spot(M, q); hi, lo, now = x[:, :i, 1].max(1), x[:, :i, 2].min(1), x[:, i - 1, 3]
        for t in range(56, n): rows.append([z, (now[t] - x[t, 0, 0]) / atr[t], (x[t, 0, 0] - prev[t]) / atr[t], (now[t] - lo[t]) / max(hi[t] - lo[t], 1e-12), (hi[t] - lo[t]) / atr[t], (now[t] - x[t, i - 31, 3]) / atr[t], (prev[t] - prev[t - 1]) / atr[t], (prev[t] - prev[t - 5]) / atr[t], (prev[t] - prev[t - 20]) / atr[t], (now[t] - H[t - 20:t].max()) / atr[t], (now[t] - L[t - 20:t].min()) / atr[t], (H[t - 1] - L[t - 1]) / atr[t], atr[t] / prev[t] * 100, D['when'][t].weekday(), list(GROUPS)[1:].index(next(g for g in list(GROUPS)[1:] if m in GROUPS[g]))]); at.append((t, i))
    return np.array(rows, float), np.array(at)
def learn(F, y, year, kind):
    """Vorhersage je Jahr ab 2013, gelernt nur aus den Jahren davor"""
    out = np.full(len(y), np.nan)
    for k in range(2013, int(year.max()) + 1):
        a, b = year < k, year == k
        if not b.any(): continue
        if kind == 'ridge': mu, sd = F[a].mean(0), F[a].std(0) + 1e-9; X = np.clip((F[a] - mu) / sd, -5, 5); w = np.linalg.solve(X.T @ X + 0.01 * len(X) * np.eye(X.shape[1]), X.T @ (y[a] - y[a].mean())); out[b] = np.clip((F[b] - mu) / sd, -5, 5) @ w + y[a].mean()
        else:
            import lightgbm as lgb
            out[b] = lgb.train(dict(objective='regression', learning_rate=0.02, num_leaves=15, min_data_in_leaf=max(100, int(a.sum()) // 100), feature_fraction=0.7, bagging_fraction=0.7, bagging_freq=1, lambda_l2=10, seed=1, num_threads=4, deterministic=True, verbose=-1), lgb.Dataset(F[a], y[a]), 200).predict(F[b])
    return out
def job(args):
    folder, m = args; D = K.market(m, K.read(f'{folder}/{m}', last=2019)); cells = [(name, condense(D, r)) for name, r in play(D, m)]; F, at = features(D, m); t, i = at.T; aim = {}
    for leave in 'CN': p, nights, ok = outcome(D, t, i, np.ones(len(t), int), leave, False); e = D['x'][t, i, 0]; aim[leave] = np.where(ok, (p - e) / D['atr'][t], np.nan)
    fee = np.array([2 * COSTS[m] * D['x'][a, b, 0] / D['atr'][a] for a, b in at]); night = K.NIGHT * D['x'][t, i, 0] / D['atr'][t]; return m, cells, dict(F=F, t=t, i=i, day=[D['when'][k] for k in t], fee=fee, night=night, aim=aim, D=dict(x=D['x'][:, :, :], when=D['when'], atr=D['atr'], M=D['M']))
def models(parts):
    """Je Modell und Ausstieg die Trades aller Märkte: erste Uhrzeit des Tages, zu der der erwartete Gewinn über den Kosten liegt"""
    F = np.vstack([q['F'] for _, _, q in parts]); year = np.concatenate([[k.year for k in q['day']] for _, _, q in parts]); out = []
    for kind in ('ridge', 'baum'):
        for leave in 'CN':
            y = np.concatenate([q['aim'][leave] for _, _, q in parts]); good = np.isfinite(y) & (year < 2020); p = np.full(len(y), np.nan); p[good] = learn(F[good], y[good], year[good], kind); k = 0; cells = {}
            for m, _, q in parts:
                z = p[k:k + len(q['t'])]; k += len(q['t']); w = np.flatnonzero(np.abs(np.nan_to_num(z)) > q['fee'] + (q['night'] if leave == 'N' else 0)); w = w[np.lexsort((q['i'][w], q['t'][w]))]; w = w[np.unique(q['t'][w], return_index=True)[1]]; cells[m] = condense(q['D'], book(q['D'], m, q['t'][w], q['i'][w], np.sign(z[w]).astype(int), leave, False))
            out.append((f'G {kind} | {leave}', cells))
    return out
def merge(name, group, cells):
    c = [cells[m] for m in GROUPS[group]]; n = sum(q['n'] for q in c); s = np.sum([q['s'] for q in c], 0); count = np.sum([q['count'] for q in c], 0); years = np.sum([q['years'] for q in c], 0)[count > 0]; mk = [q['s'].sum() for q in c if q['n']]; f = lambda k: float(sum(q[k] for q in c) / max(n, 1)); sd = s.std(ddof=1)
    return dict(name=name, group=group, n=n, s=s, gross=f('gross'), net=float(s.sum() / max(n, 1)), double=f('double'), pct=f('pct'), hit=f('wins'), t=float(s.mean() / sd * np.sqrt(len(s))) if sd else 0.0, years=years.tolist(), markets={m: float(q['s'].sum() / q['n']) for m, q in zip(GROUPS[group], c) if q['n']}, rest=float(s.sum() - np.sort(s)[-5:].sum()), plus=sum(k > 0 for k in mk) / max(len(mk), 1))
def fine(f): return f['n'] >= 300 and f['net'] > 0 and sum(k > 0 for k in f['years']) * 3 >= 2 * len(f['years']) and f['plus'] * 3 >= 2 and f['rest'] > 0 and f['double'] > 0
if __name__ == '__main__':
    with ProcessPoolExecutor(4) as pool: parts = list(pool.map(job, [(sys.argv[1], m) for m in ALL]))
    res = [merge(parts[0][1][k][0], g, {m: cells[k][1] for m, cells, _ in parts}) for k in range(len(parts[0][1])) for g in GROUPS] + [merge(name, 'Alle', cells) for name, cells in models(parts)]; old = json.load(open(sys.argv[2]))['res']
    S = np.array([q['s'] for q in res] + [q['s'] for q in old.values()]); p, _ = K.reality(S); print(len(res), 'Versuche in Runde 2, mit Runde 1', len(S))
    for q, v in zip(res, p): q['p'] = float(v); q['ok'] = bool(v < 0.05 and fine(q))
    print('vor Kosten im Plus', sum(q['gross'] > 0 for q in res), 'nach Kosten', sum(q['net'] > 0 for q in res), 'alle Bedingungen außer Korrektur', sum(fine(q) for q in res), 'größter t-Wert', f"{max(q['t'] for q in res):.2f}")
    line = lambda q: print(f"{q['name']:42} {q['group']:9} n {q['n']:6} Treffer {q['hit']:.0%} vor {q['gross']:+.3f} nach {q['net']:+.3f} doppelt {q['double']:+.3f} | % {q['pct']:+.4f} | t {q['t']:+.2f} p {q['p']:.3f} | Jahre+ {sum(k > 0 for k in q['years'])}/{len(q['years'])} Märkte+ {q['plus']:.0%} ohne 5 Wochen {q['rest']:+.0f} {'WEITER' if q['ok'] else 'sonst ok' if fine(q) else ''}")
    order = sorted(res, key=lambda q: -q['t']); print('Beste 25 nach t-Wert'); [line(q) for q in order[:25]]; print('Beste je Buchstabe'); [line(next(q for q in order if q['name'][0] == f)) for f in 'ABCDEFG']; print('Lernmodelle'); [line(q) for q in res[-4:]]
    good, seen = [], set()
    for q in order:
        if q['ok'] and q['name'][0] not in seen and len(good) < 3: seen.add(q['name'][0]); good.append((q['name'], q['group']))
    print('Weiter:', good or 'keine')
    if len(sys.argv) > 3: json.dump(dict(weiter=good, res=[{k: v for k, v in q.items() if k != 's'} for q in res]), open(sys.argv[3], 'w'))
