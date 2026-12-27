# Holt Stundenkerzen und Funding aller USDT-Perpetuals aus dem offiziellen Binance-Archiv, auch gelöschte Coins. Nur für Tests, nicht Teil der App.
# python3 scripts/dt-holen.py <Ordner> <von JJJJ-MM> <bis JJJJ-MM>   Schreibt je Coin <Ordner>/<Coin>.<von>.npz. Monate nach „bis“ werden nie angefragt.
# Den Monatsdateien fehlen einzelne Tage (z. B. 26. bis 28.02.2022 bei rund 50 Coins). Sie kommen aus den Tagesdateien; was auch dort fehlt, wird gemeldet und bricht ab, außer es steht in KNOWN.
# Ab 2024 bleiben die Krypto-Daten zu (Entscheidung vom 27.12.2026), das Programm lehnt sie ab.
import csv, datetime as dt, io, os, re, sys, time, urllib.error, urllib.parse, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
BASE = 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision'; SEALED = '2024-01'
KNOWN = {'BNXUSDT': ['2023-02-22'], 'ICPUSDT': [f'2022-09-{d}' for d in range(22, 28)], 'TLMUSDT': ['2023-03-30']}  # Coin: Tage mit Lücken in beiden Archiven, nicht geschätzt
def get(url):
    for k in range(8):
        try: return urllib.request.urlopen(url, timeout=40).read()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
        except Exception: pass
        time.sleep(0.5 * 2 ** k)
    raise RuntimeError(url)
def listing(prefix, tag):
    out, marker = [], ''
    while True:
        t = get(f'{BASE}?delimiter=/&prefix={prefix}&marker={urllib.parse.quote(marker)}').decode()
        out += re.findall(f'<{tag}>([^<]*)</{tag}>', t.split('</Prefix>', 1)[1] if tag == 'Prefix' else t)
        m = re.search('<NextMarker>([^<]*)', t)
        if not m: return out
        marker = m[1]
def rows(raw):
    z = zipfile.ZipFile(io.BytesIO(raw)); r = list(csv.reader(io.StringIO(z.read(z.namelist()[0]).decode())))
    return r[1:] if not r[0][0].isdigit() else r
def collect(coin, A, Z):
    """Kerzen und Funding eines Coins, dazu die Tage, die auch in den Tagesdateien fehlen"""
    k, f = [], []
    for kind, sink in (('klines', k), ('fundingRate', f)):
        pre = f'data/futures/um/monthly/{kind}/{coin}/' + ('1h/' if kind == 'klines' else '')
        for key in listing(pre, 'Key'):
            m = re.search(r'-(\d{4}-\d{2})\.zip$', key)
            if m and A <= m[1] <= Z: sink += rows(get(f'{BASE}/{urllib.parse.quote(key)}'))
    if not k: return None, None, []
    have = {int(r[0]) // 3600000: r for r in k}; h = sorted(have); miss = []
    for day in sorted({x // 24 for a, b in zip(h, h[1:]) if b - a > 1 for x in range(a + 1, b)}):
        name = str(dt.date(1970, 1, 1) + dt.timedelta(days=day)); raw = get(f'{BASE}/data/futures/um/daily/klines/{coin}/1h/{coin}-1h-{name}.zip')
        for r in rows(raw) if raw else []: have.setdefault(int(r[0]) // 3600000, r)
        if any(x not in have for x in range(max(day * 24, h[0]), min(day * 24 + 24, h[-1]))): miss.append(name)
    # Zeit, Eröffnung, Hoch, Tief, Schluss, Umsatz in Dollar, davon aggressive Käufe
    return np.array([[float(have[x][i]) for i in (0, 1, 2, 3, 4, 7, 10)] for x in sorted(have)]), np.array([[float(r[0]), float(r[2])] for r in f]).reshape(-1, 2), miss
def main(args):
    out, A, Z = args
    if Z >= SEALED: sys.exit(f'Ab {SEALED} bleiben die Daten zu.')
    os.makedirs(out, exist_ok=True); coins = [c for c in (p.split('/')[-2] for p in listing('data/futures/um/monthly/klines/', 'Prefix')) if re.fullmatch(r'[A-Z0-9]+USDT', c)]
    def one(coin):
        path = f'{out}/{coin}.{A}.npz'
        if os.path.exists(path): return coin, 0, []
        k, f, miss = collect(coin, A, Z)
        if k is None: return coin, 0, []
        miss = [d for d in miss if d not in KNOWN.get(coin, ())]
        if not miss: np.savez(path, k=k, f=f)
        return coin, len(k), miss
    with ThreadPoolExecutor(40) as pool: done = list(pool.map(one, coins))
    print(len(coins), 'Coins im Archiv,', sum(1 for x in done if x[1]), 'mit Kerzen,', sum(x[1] for x in done), 'Stunden')
    bad = {c: m for c, _, m in done if m}
    if bad: sys.exit(f'Lücken, nicht gespeichert: {bad}')
if __name__ == '__main__': main(sys.argv[1:4])
