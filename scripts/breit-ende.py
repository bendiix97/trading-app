# Endprüfung der Suche über viele Märkte: Einstiege 2020 bis 30.11.2026, nur Regeln, die weiterkamen, je genau einmal. Hürden am Ende von SPEC.md, nicht ändern. Nicht Teil der App.
# python3 scripts/breit-ende.py <Ordner 2019–2026> <Ordner aller Paare 2023> <Ergebnis der Suche>   Die Sperre (LOCK) wird vor der Rechnung geschrieben und danach mit dem Ergebnis gefüllt.
import datetime as dt, importlib.util, json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import breit_kern as K
_s = importlib.util.spec_from_file_location('breit_suche', os.path.join(sys.path[0], 'breit-suche.py')); S = importlib.util.module_from_spec(_s); _s.loader.exec_module(S)
A, Z = dt.date(2020, 1, 1), dt.date(2026, 12, 1); LOCK = os.path.join(sys.path[0], '..', 'daten', 'breit-endpruefung.json')
def area(f, tail, runs=20000):
    """Bereich des Schnitts je Trade, ganze Wochen gezogen"""
    n = len(f['s']); m = np.bincount(f['w'], minlength=n); r = np.random.default_rng(3); x = []
    for _ in range(runs // 1000): i = r.integers(0, n, (1000, n)); b = m[i].sum(1); x.append(f['s'][i].sum(1)[b > 0] / b[b > 0])
    x = np.sort(np.concatenate(x)); return float(x[int(len(x) * tail)]), float(x[int(np.ceil(len(x) * (1 - tail))) - 1])
def verdict(f, low):
    if f['mean'] <= 0: return 'durchgefallen'
    ok = low > 0 and f['rest'] > 0 and f['double'] > 0 and sum(v > 0 for v in f['years'].values()) >= 5 and sum(v > 0 for v in f['markets'].values()) * 3 >= 2 * len(f['markets']) and (f['hold'] is None or f['hold'] > 1.65)
    return 'bestanden' if ok else 'Kandidat'
def patch(folder, m):
    """20.02. bis 28.07.2023 fehlen der Quelle jeden Tag sechs bis acht Stunden, je Paar andere. Ergänzt aus anderen Paaren derselben Quelle, von Wochenstart bis Wochenende (17 Uhr New York)"""
    f = lambda d: dt.datetime(2023, *d, 17, tzinfo=K.ZoneInfo('America/New_York')).timestamp(); g = lambda q: K.clock(K.read(f'{folder}/{q}', 2023, 2023))[0]; return [(g(p), g(q), s) for p, q, s in K.CROSS[m]], f((2, 19)), f((7, 28))
def save(q):
    with open(LOCK, 'w') as f: json.dump(q, f)
def main(args):
    folder, spare, search = args; good = json.load(open(search))['weiter']
    if not good: sys.exit('Keine Regel kam weiter. Die Endprüfung bleibt zu.')
    if os.path.exists(LOCK): sys.exit('Die Endprüfung wurde schon benutzt.')
    save(dict(begonnen=good)); out = {}
    for k in good:
        D = [K.market(m, K.read(f'{folder}/{m}', first=2019), patch(spare, m)) for m in K.WHERE[k]]; print('Tage (kurz):', ', '.join(f"{K.MARKETS[d['m']][0]} {sum(A <= w < Z for w in d['when'])} ({d['short']}) bis {d['when'][-1]}, Uhr in {d['moved']} Wochen verschoben, {d['odd']} uneinheitlich" for d in D)); f = S.numbers([(d['m'], K.RULES[k](d)) for d in D], A, Z, k == 2); lo, hi = area(f, 0.025 / len(good)); word = verdict(f, lo); S.show(f'{k} {K.NAMES[k]}', f); print(f'   Bereich {lo:+.4f} bis {hi:+.4f}: {word.upper()}')
        out[k] = dict(urteil=word, area=[lo, hi], **{a: (b.tolist() if isinstance(b, np.ndarray) else b) for a, b in f.items() if a not in ('w', 'm', 'y', 'side')})
    save(out)
if __name__ == '__main__': main(sys.argv[1:])
