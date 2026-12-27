# Suche über viele Märkte, Runde 1: sechs feste Regeln, Einstiege 2011 bis 2019. Regeln und Hürden am Ende von SPEC.md, nicht ändern. Nicht Teil der App.
# python3 scripts/breit-suche.py <Ordner 2010–2019> [Ergebnisdatei]
import datetime as dt, json, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import breit_kern as K
A, Z = dt.date(2011, 1, 1), dt.date(2020, 1, 1)
def job(args):
    folder, m = args; D = K.market(m, K.read(f'{folder}/{m}', last=2019)); return m, len(D['when']), D['short'], {k: K.RULES[k](D) for k in K.RULES if m in K.WHERE[k]}
def numbers(parts, a, z, mix=False):
    """Kennzahlen einer Regel über ihre Märkte: nach Kosten, vor Kosten, mit doppelten Kosten und gegen bloßes Halten"""
    own, rest = [q for _, r in parts for q in r[0]], [q for _, r in parts for q in (r[1] or [])]; f = K.facts(own, a, z, K.COSTS); g = K.facts([{**q, 'nights': 0} for q in own], a, z, K.COSTS, 0); d = K.facts(own, a, z, K.COSTS, 2)
    f.update(gross=g['mean'], gross_t=g['t'], gross_pct=g['pct'], double=d['mean'], hold=K.versus(own, rest, a, z, mix) if rest else None); return f
def measure(folder, a, z):
    with ProcessPoolExecutor(4) as pool: done = list(pool.map(job, [(folder, m) for m in K.MARKETS]))
    return {k: numbers([(m, r[k]) for m, _, _, r in done if k in r], a, z, k == 2) for k in K.RULES}, {m: (n, s) for m, n, s, _ in done}
def fine(f): v = lambda q: sum(x > 0 for x in q.values()) * 3 >= 2 * len(q); return f['mean'] > 0 and v(f['years']) and v(f['markets']) and f['rest'] > 0 and f['double'] > 0 and (f['hold'] is None or f['hold'] > 1.65)
def show(name, f):
    print(f"{name:20} n {f['n']:6} Treffer {f['hit']:.1%} | Schnitt vor {f['gross']:+.4f} (t {f['gross_t']:+.2f}) nach {f['mean']:+.4f} doppelt {f['double']:+.4f} | % vor {f['gross_pct']:+.4f} nach {f['pct']:+.4f} | t {f['t']:+.2f} Sharpe {f['sharpe']:+.2f} | ohne 5 Wochen {f['rest']:+.1f} von {f['s'].sum():+.1f} | gegen Halten {'–' if f['hold'] is None else format(f['hold'], '+.2f')}" + (f" | p {f['p']:.3f}" if 'p' in f else ''))
    print('   Jahre', ' '.join(f'{y}:{v:+.1f}' for y, v in f['years'].items())); print('   Märkte', ' '.join(f'{K.MARKETS[m][0]}:{v:+.4f}' for m, v in f['markets'].items()))
if __name__ == '__main__':
    res, info = measure(sys.argv[1], A, Z); print('Tage (kurz):', ', '.join(f'{K.MARKETS[m][0]} {n} ({s})' for m, (n, s) in info.items())); p, _ = K.reality(np.array([res[k]['s'] for k in K.RULES])); good = []
    for k, q in zip(K.RULES, p):
        res[k]['p'] = float(q); show(f'{k} {K.NAMES[k]}', res[k])
        if q < 0.05 and fine(res[k]): good.append(k)
    print('Weiter:', good or 'keine')
    if len(sys.argv) > 2: json.dump(dict(weiter=good, res={k: {a: (b.tolist() if isinstance(b, np.ndarray) else b) for a, b in f.items() if a not in ('r', 'w', 'm', 'y', 'side')} for k, f in res.items()}), open(sys.argv[2], 'w'))
