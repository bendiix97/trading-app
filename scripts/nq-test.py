# Sechs feste Daytrading-Regeln im Nasdaq 100. Regeln am Ende von SPEC.md, nicht ändern. Nicht Teil der App.
# python3 scripts/nq-test.py suche <Ordner 2010–2019> [Datei]      python3 scripts/nq-test.py ende <Ordner 2010–2026> <Datei der Suche> <Ergebnisdatei>   (nur einmal, nur wer weiterkommt)
import datetime as dt, glob, json, os, sys
from zoneinfo import ZoneInfo
import numpy as np
NY = ZoneInfo('America/New_York'); COST = 0.0002; NAMES = {1: 'Erste 5 Minuten', 2: 'Üblicher Bereich', 3: 'Letzte halbe Stunde', 4: 'Erste Stunde', 5: 'Tagesrichtung', 6: 'Lücke schließen'}

def load(folder, last=9999):
    """Tage × 390 Minuten × (Eröffnung, Hoch, Tief, Schluss) in Börsenzeit"""
    x = np.vstack([np.load(p) for p in sorted(glob.glob(f'{folder}/*.npy')) if int(os.path.basename(p)[:4]) <= last]); t = x[:, 0]; d = dt.datetime.fromtimestamp(t[0], NY).date(); end = dt.datetime.fromtimestamp(t[-1], NY).date(); out, when, months, short = [], [], {}, 0
    calm = lambda a, b: np.mean((x[a:b, 2] - x[a:b, 3]) / x[a:b, 4]) if b > a else np.nan
    while d <= end:
        if d.weekday() < 5:
            a = int(dt.datetime(d.year, d.month, d.day, 9, 30, tzinfo=NY).timestamp()); jump = [calm(*np.searchsorted(t, [s, s + 900])) / calm(*np.searchsorted(t, [s - 900, s])) for s in (a - 3600, a, a + 3600)]
            if np.isfinite(jump).all(): months.setdefault((d.year, d.month), []).append(int(np.argmax(jump)) == 1)
            i, k = np.searchsorted(t, [a, a + 390 * 60]); n = k - i
            if n >= 370:
                day = np.full((390, 4), np.nan); day[((t[i:k] - a) // 60).astype(int)] = x[i:k, 1:]
                if np.isnan(day[0, 0]): day[0] = x[i, 1]
                for j in range(1, 390):
                    if np.isnan(day[j, 0]): day[j] = day[j - 1, 3]
                out.append(day); when.append(d)
            elif n > 0: short += 1
        d += dt.timedelta(1)
    bad = {m for m, v in months.items() if np.mean(v) < 0.6}; keep = [i for i, q in enumerate(when) if (q.year, q.month) not in bad]
    return np.array(out)[keep], [when[i] for i in keep], dict(kurz=short, Monate_weg=sorted(f'{a}-{b:02d}' for a, b in bad))

def prepare(x):
    """Je Tag Vortagesschluss, ATR(20, Wilder) bis zum Vortag und übliche Bewegung je Minute über 14 Tage davor"""
    n = len(x); close = x[:, -1, 3]; high, low = x[:, :, 1].max(1), x[:, :, 2].min(1); prev = np.concatenate([[np.nan], close[:-1]]); tr = np.maximum(high, prev) - np.minimum(low, prev); atr = np.full(n, np.nan)
    if n > 20:
        a = tr[1:21].mean()
        for i in range(21, n): atr[i] = a; a += (tr[i] - a) / 20
    move = np.abs(x[:, :, 3] / x[:, :1, 0] - 1); usual = np.full((n, 390), np.nan)
    for i in range(14, n): usual[i] = move[i - 14:i].mean(0)
    return dict(prev=prev, atr=atr, usual=usual)

def leave(x, side, i, stop, target=None):
    o, h, l, c = x[i:].T; hit = l <= stop if side > 0 else h >= stop; a = int(hit.argmax()) if hit.any() else 999; b = 999
    if target is not None: got = h >= target if side > 0 else l <= target; b = int(got.argmax()) if got.any() else 999
    if a <= b and a < 999: return dict(price=float(min(o[a], stop) if side > 0 else max(o[a], stop)), how='stop', until=i + a + 1)
    return dict(price=float(target), how='target', until=i + b + 1) if b < 999 else dict(price=float(c[-1]), how='time', until=390)

def play(rule, x, p):
    out = []
    for d in range(21, len(x)):
        q, prev, atr = x[d], p['prev'][d], p['atr'][d]; first = q[0, 0]; known = lambda i: q[i - 1, 3]  # Kurs, der zu Beginn von Minute i bekannt ist
        def add(side, i, stop, target=None): e = float(q[i, 0]); out.append(dict(day=d, side=side, i=i, entry=e, stop=float(stop), **leave(q, side, i, stop, target)))
        if rule == 1:
            side = int(np.sign(q[4, 3] - first)); stop = q[:5, 2].min() if side > 0 else q[:5, 1].max(); e = q[5, 0]
            if side and side * (e - stop) > 0: add(side, 5, stop, e + 10 * (e - stop))
        elif rule == 2:
            pos = None; mean = np.cumsum(q[:, 1:].mean(1)) / np.arange(1, 391)
            for i in range(30, 390, 30):
                c = known(i); u = p['usual'][d, i - 1]; up, dn = max(first, prev) * (1 + u), min(first, prev) * (1 - u)
                if pos and (c < max(up, mean[i - 1]) if pos['side'] > 0 else c > min(dn, mean[i - 1])): out.append({**pos, 'price': float(q[i, 0]), 'how': 'signal', 'until': i}); pos = None
                if not pos and (c > up or c < dn): pos = dict(day=d, side=1 if c > up else -1, i=i, entry=float(q[i, 0]))
            if pos: out.append({**pos, 'price': float(q[-1, 3]), 'how': 'time', 'until': 390})
        elif rule == 3:
            side = int(np.sign(known(30) - prev))
            if side: out.append(dict(day=d, side=side, i=360, entry=float(q[360, 0]), price=float(q[-1, 3]), how='time', until=390))
        elif rule == 4:
            hi, lo = q[:60, 1].max(), q[:60, 2].min()
            for i in range(75, 331, 15):
                side = 1 if known(i) > hi else -1 if known(i) < lo else 0
                if side: add(side, i, lo if side > 0 else hi); break
        elif rule == 5:
            m = known(150) - first; side = 1 if m > atr / 2 else -1 if m < -atr / 2 else 0
            if side: add(side, 150, q[150, 0] - side * atr / 2)
        else:
            gap = first - prev; side = -1 if gap > atr / 2 else 1 if gap < -atr / 2 else 0; e = q[5, 0]
            if side and side * (prev - e) > 0: add(side, 5, e - side * atr / 2, prev)
    return out
def net(t, cost): r = t['price'] / t['entry']; return t['side'] * (r - 1) - cost * (1 + r)

def facts(trades, when, a, z):
    """Kennzahlen in Prozent des Einstiegs, Einstiege von a bis vor z"""
    t = [q for q in trades if a <= when[q['day']] < z]; week = lambda d: (d.toordinal() - 1) // 7; w0, n = week(a), week(z - dt.timedelta(1)) - week(a) + 1
    if not t: return dict(n=0, ok=False)
    v = {c: np.array([net(q, c) for q in t]) * 100 for c in (0, COST, 2 * COST, 0.0007)}; r = v[COST]; w = np.array([week(when[q['day']]) - w0 for q in t]); s = np.bincount(w, r, n); y = np.array([when[q['day']].year for q in t]); cum = np.concatenate([[0], np.cumsum(r)]); years = {int(k): float(r[y == k].sum()) for k in np.unique(y)}
    risk = [abs(q['entry'] - q['stop']) / q['entry'] * 100 for q in t if 'stop' in q]
    side = np.array([q['side'] for q in t]); f = dict(n=len(t), hit=float((r > 0).mean()), gross=float(v[0].mean()), net=float(r.mean()), sum=float(r.sum()), double=float(v[2 * COST].mean()), kraken=float(v[0.0007].mean()), years=years, rest=float(s.sum() - np.sort(s)[-5:].sum()), down=float((np.maximum.accumulate(cum) - cum).max()), t=float(s.mean() / s.std(ddof=1) * np.sqrt(n)), stop=float(np.mean(risk)) if risk else None, R=float(np.mean([net(q, COST) / (abs(q['entry'] - q['stop']) / q['entry']) for q in t])) if risk else None, long=float(r[side > 0].sum()), short=float(r[side < 0].sum()))
    f['week'], f['r'], f['weeks'] = w, r, n; f['ok'] = f['net'] > 0 and sum(k > 0 for k in years.values()) * 3 >= 2 * len(years) and f['rest'] > 0 and f['double'] > 0; return f
def area(f, tail, runs=10000):
    s, m = np.bincount(f['week'], f['r'], f['weeks']), np.bincount(f['week'], minlength=f['weeks']); i = np.random.default_rng(3).integers(0, f['weeks'], (runs, f['weeks'])); b = m[i].sum(1); x = np.sort(s[i].sum(1)[b > 0] / b[b > 0]); return float(x[int(len(x) * tail)]), float(x[int(np.ceil(len(x) * (1 - tail))) - 1])
def show(k, f):
    if not f['n']: print(k, NAMES[k], 'keine Trades'); return
    opt = lambda x, s='+.2f': '–' if x is None else format(x, s)
    print(f"{k} {NAMES[k]:20} n {f['n']:5} Treffer {f['hit']:.1%} | Schnitt % vor {f['gross']:+.4f} nach {f['net']:+.4f} doppelt {f['double']:+.4f} Kraken {f['kraken']:+.4f} | Summe {f['sum']:+.1f} Rückgang {f['down']:.1f} ohne 5 Wochen {f['rest']:+.1f} | t {f['t']:+.2f} | Stop % {opt(f['stop'], '.2f')} R {opt(f['R'], '+.3f')} | Long {f['long']:+.1f} Short {f['short']:+.1f}")
    print('   Jahre', ' '.join(f'{y}:{v:+.1f}' for y, v in f['years'].items()), 'WEITER' if f['ok'] else '')

if __name__ == '__main__':
    clean = lambda f: {k: v for k, v in f.items() if k not in ('week', 'r')}
    if sys.argv[1] == 'suche':
        x, when, info = load(sys.argv[2], 2019); assert when[-1].year == 2019; p = prepare(x); print(len(x), 'Tage', when[0], 'bis', when[-1], info); res = {}
        for k in NAMES: res[k] = facts(play(k, x, p), when, dt.date(2011, 1, 1), dt.date(2020, 1, 1)); show(k, res[k])
        good = [k for k in NAMES if res[k]['ok']]; print('Weiter:', good or 'keine')
        if len(sys.argv) > 3: json.dump(dict(weiter=good, res={k: clean(v) for k, v in res.items()}), open(sys.argv[3], 'w'))
    else:
        good = json.load(open(sys.argv[3]))['weiter']; path = sys.argv[4]
        if not good: sys.exit('Keine Regel kam weiter. Die Endprüfung bleibt zu.')
        if os.path.exists(path): sys.exit('Die Endprüfung wurde schon benutzt.')
        x, when, info = load(sys.argv[2]); p = prepare(x); print(len(x), 'Tage bis', when[-1], info); a, z = dt.date(2020, 1, 1), dt.date(2026, 12, 1); out = {}
        for k in good:
            t = play(k, x, p); f = facts(t, when, a, z); lo, hi = area(f, 0.005 / len(good)); show(k, f); fine = f['net'] > 0 and lo > 0 and f['rest'] > 0 and sum(v > 0 for v in f['years'].values()) >= 5 and f['double'] > 0
            word = 'Bestanden' if fine else 'Kandidat' if f['net'] > 0 else 'durchgefallen'; print(f'   Bereich {lo:+.4f} bis {hi:+.4f}: {word}'); out[k] = dict(clean(f), area=[lo, hi], urteil=word)
            since = {1: dt.date(2023, 5, 1), 2: dt.date(2024, 6, 1), 3: dt.date(2018, 9, 1)}.get(k)
            if since: g = facts(t, when, max(a, since), z); print('   seit Veröffentlichung', max(a, since), end=': '); show(k, g); out[k]['seit'] = clean(g)
        json.dump(out, open(path, 'w'))
