# Holt Stundenkerzen und Funding aller USDT-Perpetuals aus dem offiziellen Binance-Archiv, auch gelöschte Coins. Nur für Tests, nicht Teil der App.
# python3 scripts/dt-holen.py <Ordner> <von JJJJ-MM> <bis JJJJ-MM>   Schreibt je Coin <Ordner>/<Coin>.<von>.npz. Monate nach „bis“ werden nie angefragt.
import csv, io, os, re, sys, time, urllib.parse, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
BASE = 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision'; OUT, A, Z = sys.argv[1:4]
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
def one(coin):
    path = f'{OUT}/{coin}.{A}.npz'
    if os.path.exists(path): return 0
    k, f = [], []
    for kind, sink in (('klines', k), ('fundingRate', f)):
        pre = f'data/futures/um/monthly/{kind}/{coin}/' + ('1h/' if kind == 'klines' else '')
        for key in listing(pre, 'Key'):
            m = re.search(r'-(\d{4}-\d{2})\.zip$', key)
            if m and A <= m[1] <= Z: sink += rows(get(f'{BASE}/{urllib.parse.quote(key)}'))
    if not k: return 0
    # Zeit, Eröffnung, Hoch, Tief, Schluss, Umsatz in Dollar, davon aggressive Käufe
    np.savez(path, k=np.array([[float(r[i]) for i in (0, 1, 2, 3, 4, 7, 10)] for r in k]), f=np.array([[float(r[0]), float(r[2])] for r in f]).reshape(-1, 2))
    return len(k)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    coins = [p.split('/')[-2] for p in listing('data/futures/um/monthly/klines/', 'Prefix')]
    coins = [c for c in coins if re.fullmatch(r'[A-Z0-9]+USDT', c)]
    with ThreadPoolExecutor(40) as pool: n = list(pool.map(one, coins))
    print(len(coins), 'Coins im Archiv,', sum(1 for x in n if x), 'mit Kerzen,', sum(n), 'Stunden')
