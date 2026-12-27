# Freie Daytrading-Suche: rechnet alle Varianten für 2021 bis 2023 und wählt nach den festen Regeln in SPEC.md höchstens drei aus. Öffnet keine Daten ab 2024.
# python3 scripts/dt-suche.py <Ordner von dt-holen.py> [Ergebnisdatei] [2]   Mit 2 am Ende auch die zweite Runde
import datetime as dt, json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dt_kern as K, dt_runde2 as R
stamp = lambda y, m=1, day=1: int(dt.datetime(y, m, day, tzinfo=dt.timezone.utc).timestamp())
WEEK = 7 * 24

def measure(d, sd, v, a, z, cost=1.0):
    """Trades mit Einstieg von a bis vor z (Stunden seit d['t0'])"""
    t, c = np.nonzero(v['S']); ok = (t + 1 >= a) & (t + 1 < z); t, c = t[ok], c[ok]
    return K.play(d, sd, t, c, v['S'][t, c], v['hold'], cost)
def weeks(d, r, a): return ((r['at'] + d['t0'] // 3600 - 96) // WEEK - (a + d['t0'] // 3600 - 96) // WEEK).astype(int)  # Montag 0 Uhr UTC
def years(d, r): return (r['at'] + d['t0'] // 3600).astype('datetime64[h]')
def facts(d, r, a, n):
    w = weeks(d, r, a); y = years(d, r).astype('datetime64[Y]').astype(int) + 1970; s = np.bincount(w, r['net'], n); best5 = np.sort(s)[-5:].sum()
    order = np.argsort(r['until'], kind='stable'); cum = np.concatenate([[0], np.cumsum(r['net'][order])])
    return dict(n=len(w), days=len(np.unique(r['at'] // 24)), gross=float(r['gross'].mean()) if len(w) else 0.0, net=float(r['net'].mean()) if len(w) else 0.0, sum=float(r['net'].sum()), hit=float((r['net'] > 0).mean()) if len(w) else 0.0, years={int(k): float(r['net'][y == k].sum()) for k in np.unique(y)}, rest=float(s.sum() - best5), down=float((np.maximum.accumulate(cum) - cum).max()), t=float(s.mean() / max(s.std(ddof=1), 1e-12) * np.sqrt(n)), stop=float(r['risk'].mean()) if len(w) else 0.0), s
def rotated(d, sd, v, a, z, place, runs=500, seed=4):
    """Fairer Zufallsvergleich: der ganze Signalkalender um eine gemeinsame Strecke verschoben (31 Tage bis Länge minus 31, im Kreis), jeder Coin ersetzt durch den mit gleichem Umsatzplatz am neuen Tag.
    Tageszeit-Signale auch um Stunden. Gibt je Lauf Schnitt und t-Wert der Wochensummen. Ersetzt den alten Vergleich (je Tag 1 bis 14 Tage vor oder zurück), der bei Ausbrüchen vor dem Anstieg kaufte."""
    rank, coin = place; t, c = np.nonzero(v['S']); ok = (t + 1 >= a) & (t + 1 < z); t, c = t[ok], c[ok]; side = v['S'][t, c]; r = np.random.default_rng(seed); out = []; first, N = a // 24, (z - a) // 24; day = np.maximum(t // 24, first); k = rank[day, c]; n = int(weeks(d, dict(at=np.array([z - 1])), a)[0]) + 1
    for _ in range(runs):
        x = first + (day - first + r.integers(31, N - 30)) % N; h = (t % 24 + (r.integers(0, 24) if v['fam'] == 'Tageszeit' else 0)) % 24; c2 = coin[x, k]; ok = (k >= 0) & (c2 >= 0) & (x * 24 + h + 1 < z)
        q = K.play(d, sd, x[ok] * 24 + h[ok], c2[ok], side[ok], v['hold']); s = np.bincount(weeks(d, q, a), q['net'], n); out.append((q['net'].mean(), s.mean() / s.std(ddof=1) * np.sqrt(n)))
    return np.array(out)

if __name__ == '__main__':
    d = K.load(sys.argv[1], stamp(2024)); a, z = stamp(2021) // 3600 - d['t0'] // 3600, stamp(2024) // 3600 - d['t0'] // 3600
    assert z == len(d['C']), 'Daten müssen genau Ende 2023 enden'
    sd = K.daily_sd(d); V = K.signals(d) + (R.combos(d) + R.models(d, (2021, 7), (2024, 1)) if sys.argv[-1] == '2' else []); n = int((z - 1 + d['t0'] // 3600 - 96) // WEEK - (a + d['t0'] // 3600 - 96) // WEEK + 1)
    print(len(d['coins']), 'Coins,', len(V), 'Varianten,', n, 'Wochen')
    def job(v):
        r = measure(d, sd, v, a, z); f, s = facts(d, r, a, n); f['double'] = float(measure(d, sd, v, a, z, 2.0)['net'].mean()) if f['n'] else 0.0; return f, s
    with ThreadPoolExecutor(4) as pool: res = list(pool.map(job, V))
    W = np.array([s for _, s in res]).T; p = K.reality(W); rows = []
    for v, (f, _), q in zip(V, res, p):
        f.update(fam=v['fam'], name=v['name'], p=float(q)); f['ok'] = f['n'] >= 300 and f['days'] >= 100 and all(f['years'].get(y, 0) > 0 for y in (2021, 2022, 2023)) and f['rest'] > 0 and f['double'] > 0; rows.append(f)
    order = sorted(range(len(V)), key=lambda i: -rows[i]['t'])
    head = f"{'Variante':40} {'n':>6} {'Tage':>5} {'Treffer':>7} {'vor':>7} {'nach':>7} {'Summe':>8} {'2021':>7} {'2022':>7} {'2023':>7} {'ohne5W':>8} {'doppelt':>7} {'t':>6} {'p':>6}"
    print(head)
    for i in order:
        f = rows[i]; print(f"{f['name']:40} {f['n']:6} {f['days']:5} {f['hit']:7.1%} {f['gross']:+7.3f} {f['net']:+7.3f} {f['sum']:+8.1f} " + ' '.join(f"{f['years'].get(y, 0):+7.1f}" for y in (2021, 2022, 2023)) + f" {f['rest']:+8.1f} {f['double']:+7.3f} {f['t']:+6.2f} {f['p']:6.3f} {'WEITER' if f['ok'] else ''}")
    chosen, fams, place = [], set(), K.places(d)
    for i in order:
        f = rows[i]
        if not f['ok'] or f['fam'] in fams or len(chosen) == 3: continue
        x = rotated(d, sd, V[i], a, z, place); f['chance'] = float((x[:, 0] < f['net']).mean()); print(f"{f['name']}: besser als {f['chance']:.1%} der verschobenen Trades (deren Schnitt {x[:, 0].mean():+.3f}), nach t-Wert {(x[:, 1] < f['t']).mean():.1%}")
        if f['chance'] >= 0.95: chosen.append(f['name']); fams.add(f['fam'])
    print('Nach den festen Bedingungen weiter:', chosen or 'keine', '| Die Krypto-Endprüfung bleibt trotzdem zu, siehe SPEC.md')
    if len(sys.argv) > 2: json.dump(dict(rows=rows, chosen=chosen), open(sys.argv[2], 'w'))
